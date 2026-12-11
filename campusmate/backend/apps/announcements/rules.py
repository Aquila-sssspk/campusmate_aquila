"""
Pure business rules for announcements (no database access), easy to unit test.
"""
from datetime import timedelta
from urllib.parse import urlparse

from apps.core.catalog import DEPARTMENT_LABELS, FACULTY_LABELS

CLOSING_SOON_WINDOW = timedelta(hours=24)

REG_NONE = "none"  # no registration deadline
REG_OPEN = "open"
REG_CLOSING_SOON = "closing_soon"
REG_CLOSED = "closed"
REG_CANCELLED = "cancelled"


def matches_audience(announcement, user) -> bool:
    """
    Audience matching rules:
    - audience_all targets every student.
    - Within one field (faculties / departments / years) selections are ORed.
    - Across populated fields the conditions are ANDed.
    - An empty field imposes no restriction.
    Targeting is about relevance, not confidential access control.
    """
    if announcement.audience_all:
        return True
    checks = (
        (announcement.audience_faculties, getattr(user, "faculty", None)),
        (announcement.audience_departments, getattr(user, "department", None)),
        (announcement.audience_years, getattr(user, "year_of_study", None)),
    )
    for allowed, value in checks:
        if not allowed:
            continue
        if value in (None, "") or value not in allowed:
            return False
    return True


def registration_state(announcement, now) -> str:
    """Registration closure is derived from the deadline; it is never stored."""
    if announcement.status == "cancelled":
        return REG_CANCELLED
    deadline = announcement.registration_deadline
    if deadline is None:
        return REG_NONE
    if now >= deadline:
        return REG_CLOSED
    if deadline - now <= CLOSING_SOON_WINDOW:
        return REG_CLOSING_SOON
    return REG_OPEN


def registration_is_open(announcement, now) -> bool:
    return registration_state(announcement, now) in (REG_OPEN, REG_CLOSING_SOON)


def is_safe_external_url(url: str) -> bool:
    """Only absolute http(s) URLs with a host are allowed as action links."""
    if not url or len(url) > 500:
        return False
    try:
        parsed = urlparse(url.strip())
    except ValueError:
        return False
    return parsed.scheme in ("http", "https") and bool(parsed.netloc) and " " not in url


def audience_summary(announcement) -> str:
    if announcement.audience_all:
        return "All students"
    parts = []
    if announcement.audience_faculties:
        parts.append(", ".join(FACULTY_LABELS.get(f, f) for f in announcement.audience_faculties))
    if announcement.audience_departments:
        parts.append(
            ", ".join(DEPARTMENT_LABELS.get(d, d) for d in announcement.audience_departments)
        )
    if announcement.audience_years:
        years = sorted(announcement.audience_years)
        parts.append("Year " + ", ".join(str(y) for y in years))
    return " · ".join(parts) if parts else "All students"


RELEVANCE_RANK = {"urgent": 0, "important": 1, "necessary": 2, "optional": 3}


def for_you_sort_key(announcement, followed_categories):
    """Pinned first, then relevance level (Urgent on top), then followed categories, then newest.
    Nothing relevant is hidden."""
    rank = RELEVANCE_RANK.get(getattr(announcement, "relevance", "necessary"), 2)
    followed = 0 if announcement.category in (followed_categories or []) else 1
    published = announcement.published_at.timestamp() if announcement.published_at else 0
    pinned = 0 if getattr(announcement, "pinned", False) else 1
    return (pinned, rank, followed, -published)


# ---------------------------------------------------------------------------
# Custom registration forms
# ---------------------------------------------------------------------------
import re  # noqa: E402

FIELD_TYPES = ("text", "textarea", "email", "tel", "number", "select")
MAX_FIELDS = 15
MAX_ANSWER_LENGTH = 1000
_PHONE = re.compile(r"^\+?[0-9][0-9\s\-()]{5,19}$")
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _slug(text):
    return re.sub(r"[^a-z0-9]+", "_", (text or "").lower()).strip("_")[:40]


def clean_form_fields(fields):
    """Validate and normalise a staff-defined form. Returns (fields, error_message)."""
    if not isinstance(fields, list):
        return None, "Form fields must be a list."
    if len(fields) > MAX_FIELDS:
        return None, f"A form can have at most {MAX_FIELDS} fields."
    cleaned, keys = [], set()
    for i, f in enumerate(fields, start=1):
        if not isinstance(f, dict):
            return None, f"Field {i} is invalid."
        label = str(f.get("label", "")).strip()[:80]
        if not label:
            return None, f"Field {i} needs a label."
        ftype = f.get("type", "text")
        if ftype not in FIELD_TYPES:
            return None, f"Field “{label}” has an unknown type."
        key = _slug(f.get("key") or label) or f"field_{i}"
        base, n = key, 2
        while key in keys:
            key, n = f"{base}_{n}", n + 1
        keys.add(key)
        options = []
        if ftype == "select":
            raw = f.get("options") or []
            if isinstance(raw, str):
                raw = raw.split(",")
            options = [str(o).strip()[:80] for o in raw if str(o).strip()][:20]
            if not options:
                return None, f"Add at least one option to “{label}”."
        cleaned.append(
            {"key": key, "label": label, "type": ftype, "required": bool(f.get("required")), "options": options}
        )
    return cleaned, None


def clean_answers(fields, answers):
    """Validate a student's answers against the form. Returns (cleaned, errors)."""
    answers = answers if isinstance(answers, dict) else {}
    cleaned, errors = {}, {}
    for f in fields:
        value = answers.get(f["key"], "")
        value = "" if value is None else str(value).strip()
        if len(value) > MAX_ANSWER_LENGTH:
            errors[f["key"]] = "This answer is too long."
            continue
        if not value:
            if f.get("required"):
                errors[f["key"]] = "This field is required."
            cleaned[f["key"]] = ""
            continue
        t = f["type"]
        if t == "email" and not _EMAIL.match(value):
            errors[f["key"]] = "Enter a valid email address."
        elif t == "tel" and not _PHONE.match(value):
            errors[f["key"]] = "Enter a valid phone number."
        elif t == "number" and not re.fullmatch(r"-?\d+(\.\d+)?", value):
            errors[f["key"]] = "Enter a number."
        elif t == "select" and value not in f.get("options", []):
            errors[f["key"]] = "Choose one of the options."
        cleaned[f["key"]] = value
    return cleaned, errors


def sniff_image_type(data: bytes):
    """Return the MIME type for JPEG/PNG/WebP/GIF by magic bytes, else None."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    return None
