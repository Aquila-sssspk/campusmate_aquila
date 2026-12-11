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


def for_you_sort_key(announcement, followed_categories):
    """Followed categories first, then newest. Nothing relevant is hidden."""
    followed = 0 if announcement.category in (followed_categories or []) else 1
    published = announcement.published_at.timestamp() if announcement.published_at else 0
    return (followed, -published)
