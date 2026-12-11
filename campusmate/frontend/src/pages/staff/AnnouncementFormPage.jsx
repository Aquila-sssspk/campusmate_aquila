import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import FormBuilder from "../../components/announcements/FormBuilder";
import PosterImage from "../../components/announcements/PosterImage";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { CATEGORIES, RELEVANCE_LEVELS, YEARS } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useMeta } from "../../hooks/useMeta";
import { fromBangkokInput, toBangkokInput } from "../../utils/format";

const EMPTY_FORM = {
  title: "",
  description: "",
  category: "general",
  relevance: "necessary",
  audience_all: true,
  audience_faculties: [],
  audience_departments: [],
  audience_years: [],
  event_at: "",
  location: "",
  registration_deadline: "",
  action_label: "",
  action_url: "",
  publisher_name: "",
  registration_enabled: false,
  registration_fields: [],
  seat_limit_enabled: false,
  seat_limit: "",
  after_registration_message: "",
  after_registration_link: "",
  pinned: false,
  expires_at: "",
};

const POSTER_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

function validate(form) {
  const errors = {};
  if (form.title.trim().length < 5) errors.title = "Title must be at least 5 characters.";
  if (!form.description.trim()) errors.description = "Description is required.";
  if (
    !form.audience_all &&
    !form.audience_faculties.length &&
    !form.audience_departments.length &&
    !form.audience_years.length
  )
    errors.audience = "Choose “All students” or at least one faculty, department or year.";
  if (form.action_url && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(form.action_url.trim()))
    errors.action_url = "Use a full link starting with https:// or http://";
  if (form.action_label && !form.action_url && !form.registration_enabled)
    errors.action_url = "Add a link, or turn on the in-app registration form below.";
  if (form.seat_limit_enabled && !(Number(form.seat_limit) >= 1 && Number.isInteger(Number(form.seat_limit))))
    errors.seat_limit = "Enter the number of seats (a whole number, 1 or more).";
  if (form.after_registration_link && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(form.after_registration_link.trim()))
    errors.after_registration_link = "Use a full link starting with https:// or http://";
  if (form.registration_enabled && !form.registration_fields.length)
    errors.registration_fields = "Add at least one field to the registration form.";
  if (form.registration_fields.some((f) => !f.label.trim()))
    errors.registration_fields = "Every form field needs a label.";
  if (form.registration_fields.some((f) => f.type === "select" && !(f.options || []).some((o) => o.trim())))
    errors.registration_fields = "Dropdown fields need at least one option.";
  if (form.expires_at && form.event_at && form.expires_at < form.event_at)
    errors.expires_at = "The post would disappear before the event. Pick a later time or leave it empty.";
  if (form.registration_deadline && form.event_at && form.registration_deadline > form.event_at)
    errors.registration_deadline = "Registration should close before the event starts.";
  return errors;
}

export default function AnnouncementFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const showToast = useToast();
  const { user } = useAuth();
  const { meta } = useMeta();

  const [form, setForm] = useState({ ...EMPTY_FORM, publisher_name: user.office || "" });
  const [original, setOriginal] = useState(null);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [posterFile, setPosterFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState(null);
  const [removePoster, setRemovePoster] = useState(false);
  const [posterError, setPosterError] = useState("");
  const [qrFile, setQrFile] = useState(null);
  const [qrPreview, setQrPreview] = useState(null);
  const [removeQr, setRemoveQr] = useState(false);
  const [qrError, setQrError] = useState("");

  useEffect(() => {
    if (!isEdit) return undefined;
    let active = true;
    announcementsApi
      .get(id)
      .then((item) => {
        if (!active) return;
        setOriginal(item);
        setForm({
          title: item.title,
          description: item.description,
          category: item.category,
          relevance: item.relevance,
          audience_all: item.audience_all,
          audience_faculties: item.audience_faculties,
          audience_departments: item.audience_departments,
          audience_years: item.audience_years,
          event_at: toBangkokInput(item.event_at),
          location: item.location,
          registration_deadline: toBangkokInput(item.registration_deadline),
          action_label: item.action_label,
          action_url: item.action_url,
          publisher_name: item.publisher_name,
          registration_enabled: item.registration_enabled,
          registration_fields: item.registration_fields,
          seat_limit_enabled: Boolean(item.seat_limit),
          seat_limit: item.seat_limit ? String(item.seat_limit) : "",
          after_registration_message: item.after_registration?.message || "",
          after_registration_link: item.after_registration?.link || "",
          pinned: Boolean(item.pinned),
          expires_at: toBangkokInput(item.expires_at),
        });
      })
      .catch((err) => active && setLoadError(err))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id, isEdit]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggleIn = (key, value) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value],
    }));

  const chooseQr = (e) => {
    const file = e.target.files?.[0];
    setQrError("");
    if (!file) return;
    if (!POSTER_TYPES.includes(file.type) || file.size > 2 * 1024 * 1024) {
      setQrError("Use a JPG, PNG, WebP or GIF image up to 2 MB.");
      e.target.value = "";
      return;
    }
    if (qrPreview) URL.revokeObjectURL(qrPreview);
    setQrFile(file);
    setQrPreview(URL.createObjectURL(file));
    setRemoveQr(false);
  };

  const choosePoster = (e) => {
    const file = e.target.files?.[0];
    setPosterError("");
    if (!file) return;
    if (!POSTER_TYPES.includes(file.type)) {
      setPosterError("Use a JPG, PNG, WebP or GIF image.");
      e.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPosterError("The poster must be 2 MB or smaller.");
      e.target.value = "";
      return;
    }
    if (posterPreview) URL.revokeObjectURL(posterPreview);
    setPosterFile(file);
    setPosterPreview(URL.createObjectURL(file));
    setRemovePoster(false);
  };

  const payload = () => ({
    ...form,
    seat_limit_enabled: undefined,
    seat_limit: form.seat_limit_enabled ? Number(form.seat_limit) : null,
    after_registration_message: form.after_registration_message.trim(),
    after_registration_link: form.after_registration_link.trim(),
    title: form.title.trim(),
    description: form.description.trim(),
    location: form.location.trim(),
    action_label: form.action_label.trim(),
    action_url: form.action_url.trim(),
    event_at: fromBangkokInput(form.event_at),
    registration_deadline: fromBangkokInput(form.registration_deadline),
    expires_at: fromBangkokInput(form.expires_at),
    registration_fields: form.registration_fields.map((f) => ({
      ...f,
      label: f.label.trim(),
      options: (f.options || []).map((o) => o.trim()).filter(Boolean),
    })),
  });

  /** mode: "draft" | "preview" | "publish" | "update" */
  const submit = async (mode) => {
    setServerError("");
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) {
      showToast("Please fix the highlighted fields.", "error");
      return;
    }
    setSaving(mode);
    try {
      const saved = isEdit ? await announcementsApi.update(id, payload()) : await announcementsApi.create(payload());
      if (posterFile) await announcementsApi.uploadPoster(saved.id, posterFile);
      else if (removePoster) await announcementsApi.removePoster(saved.id);
      if (qrFile) await announcementsApi.uploadAfterImage(saved.id, qrFile);
      else if (removeQr) await announcementsApi.removeAfterImage(saved.id);
      if (mode === "publish") {
        await announcementsApi.publish(saved.id);
        showToast("Published. Matching students were notified.", "success");
        navigate("/staff?status=published");
      } else if (mode === "preview") {
        navigate(`/announcements/${saved.id}`);
      } else if (mode === "update") {
        showToast("Changes saved. Students who saved it are notified about date, deadline or location changes.", "success");
        navigate(`/staff?status=${saved.status}`);
      } else {
        showToast(saved.status === "draft" ? "Draft saved." : "Changes saved.", "success");
        navigate(`/staff?status=${saved.status}`);
      }
    } catch (err) {
      setServerError(getErrorMessage(err));
    } finally {
      setSaving(null);
    }
  };

  const doCancel = async () => {
    setSaving("cancel");
    try {
      await announcementsApi.cancel(id);
      showToast("Announcement cancelled. Savers were notified.", "success");
      navigate("/staff?status=cancelled");
    } catch (err) {
      setServerError(getErrorMessage(err));
    } finally {
      setSaving(null);
      setConfirmCancel(false);
    }
  };

  const doDelete = async () => {
    setSaving("delete");
    try {
      await announcementsApi.remove(id);
      showToast("Announcement deleted.", "success");
      navigate("/staff");
    } catch (err) {
      setServerError(getErrorMessage(err));
      setSaving(null);
      setConfirmDelete(false);
    }
  };

  if (loading) return <Spinner />;
  if (loadError) return <ErrorState error={loadError} />;

  const isPublished = original?.status === "published";
  const fieldError = (k) =>
    errors[k] && (
      <p className="field-error" id={`${k}-error`} role="alert">
        {errors[k]}
      </p>
    );

  return (
    <section>
      <Link to="/staff" className="back-btn">← Back to dashboard</Link>
      <PageHeading
        eyebrow={isEdit ? `EDITING · ${original?.status_display?.toUpperCase()}` : "NEW ANNOUNCEMENT"}
        title={isEdit ? "Edit announcement" : "Create announcement"}
        description="Required: title, description, category and audience. Everything else is optional."
      />

      <form className="panel form-panel" onSubmit={(e) => { e.preventDefault(); submit(isPublished ? "update" : "publish"); }} noValidate>
        {serverError && <div className="form-error" role="alert">{serverError}</div>}

        <label htmlFor="title">Title *</label>
        <input id="title" maxLength={200} value={form.title} onChange={(e) => set("title", e.target.value)}
          aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? "title-error" : undefined} />
        {fieldError("title")}

        <label htmlFor="description">Description *</label>
        <textarea id="description" rows={7} value={form.description} onChange={(e) => set("description", e.target.value)}
          aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? "description-error" : undefined} />
        {fieldError("description")}

        <label htmlFor="category">Category *</label>
        <select id="category" value={form.category} onChange={(e) => set("category", e.target.value)}>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>

        <fieldset>
          <legend>Relevance level *</legend>
          <p className="muted small-note">Urgent and Important posts are shown first in students' “For you” feed.</p>
          <div className="relevance-picker">
            {RELEVANCE_LEVELS.map((r) => (
              <label key={r.value} className={`relevance-option rel-${r.value}${form.relevance === r.value ? " on" : ""}`}>
                <input type="radio" name="relevance" value={r.value} checked={form.relevance === r.value}
                  onChange={() => set("relevance", r.value)} />
                <span>
                  <strong>{r.label}</strong>
                  <small>{r.hint}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Visibility</legend>
          <label className="switch-row">
            <input type="checkbox" checked={form.pinned} onChange={(e) => set("pinned", e.target.checked)} />
            📌 Pin to the top of students' feeds
          </label>
          <label htmlFor="expires_at">Hide automatically after (optional, Bangkok time)</label>
          <input id="expires_at" type="datetime-local" value={form.expires_at}
            onChange={(e) => set("expires_at", e.target.value)} aria-invalid={Boolean(errors.expires_at)} />
          {fieldError("expires_at")}
          <p className="muted small-note">After this time students no longer see the post. You still see it here.</p>
        </fieldset>

        <fieldset aria-describedby={errors.audience ? "audience-error" : undefined}>
          <legend>Intended audience *</legend>
          <div className="radio-row">
            <label><input type="radio" name="aud" checked={form.audience_all} onChange={() => set("audience_all", true)} /> All students</label>
            <label><input type="radio" name="aud" checked={!form.audience_all} onChange={() => set("audience_all", false)} /> Selected students</label>
          </div>
          {!form.audience_all && (
            <div className="audience-picker">
              <p className="muted small-note">
                Within a group any selection matches (OR). Across groups all must match (AND). Leave a group empty to not
                restrict it. {meta?.sample_data_notice}
              </p>
              <p className="picker-title">Faculties</p>
              <div className="chip-group">
                {meta?.faculties.map((f) => (
                  <label key={f.value} className={`chip${form.audience_faculties.includes(f.value) ? " on" : ""}`}>
                    <input type="checkbox" checked={form.audience_faculties.includes(f.value)} onChange={() => toggleIn("audience_faculties", f.value)} />
                    {f.label}
                  </label>
                ))}
              </div>
              <p className="picker-title">Departments</p>
              <div className="chip-group">
                {meta?.faculties.flatMap((f) => f.departments).map((d) => (
                  <label key={d.value} className={`chip${form.audience_departments.includes(d.value) ? " on" : ""}`}>
                    <input type="checkbox" checked={form.audience_departments.includes(d.value)} onChange={() => toggleIn("audience_departments", d.value)} />
                    {d.label}
                  </label>
                ))}
              </div>
              <p className="picker-title">Years of study</p>
              <div className="chip-group">
                {YEARS.map((y) => (
                  <label key={y} className={`chip${form.audience_years.includes(y) ? " on" : ""}`}>
                    <input type="checkbox" checked={form.audience_years.includes(y)} onChange={() => toggleIn("audience_years", y)} />
                    Year {y}
                  </label>
                ))}
              </div>
            </div>
          )}
          {fieldError("audience")}
        </fieldset>

        <fieldset>
          <legend>Event and registration (optional)</legend>
          <p className="tz-note" role="note">🕒 Enter all dates and times in <strong>Bangkok time (Asia/Bangkok, UTC+7)</strong>.</p>
          <div className="form-row">
            <div>
              <label htmlFor="event_at">Event date &amp; time</label>
              <input id="event_at" type="datetime-local" value={form.event_at} onChange={(e) => set("event_at", e.target.value)} />
            </div>
            <div>
              <label htmlFor="registration_deadline">Registration deadline</label>
              <input id="registration_deadline" type="datetime-local" value={form.registration_deadline}
                onChange={(e) => set("registration_deadline", e.target.value)}
                aria-invalid={Boolean(errors.registration_deadline)} />
              {fieldError("registration_deadline")}
            </div>
          </div>
          <label className="switch-row">
            <input type="checkbox" checked={form.seat_limit_enabled}
              onChange={(e) => set("seat_limit_enabled", e.target.checked)} />
            Limit available seats
          </label>
          {form.seat_limit_enabled && (
            <>
              <label htmlFor="seat_limit">Number of seats</label>
              <input id="seat_limit" type="number" min={1} step={1} inputMode="numeric" value={form.seat_limit}
                onChange={(e) => set("seat_limit", e.target.value)} aria-invalid={Boolean(errors.seat_limit)}
                aria-describedby="seat-help" className="seat-input" />
              {fieldError("seat_limit")}
              <p id="seat-help" className="muted small-note">
                {form.registration_enabled
                  ? "Registration closes automatically when all seats are taken."
                  : "Turn on the in-app registration form below to count seats automatically. Otherwise the number is shown to students for information."}
              </p>
            </>
          )}
          <label htmlFor="location">Location</label>
          <input id="location" maxLength={200} value={form.location} onChange={(e) => set("location", e.target.value)} />
          <div className="form-row">
            <div>
              <label htmlFor="action_label">Button label</label>
              <input id="action_label" maxLength={40} placeholder="Register / View details" value={form.action_label}
                onChange={(e) => set("action_label", e.target.value)} />
            </div>
            <div>
              <label htmlFor="action_url">Link (https://…)</label>
              <input id="action_url" type="url" maxLength={500} placeholder="https://" value={form.action_url}
                onChange={(e) => set("action_url", e.target.value)} aria-invalid={Boolean(errors.action_url)} />
              {fieldError("action_url")}
            </div>
          </div>
          <p className="muted small-note">Link to documents such as PDFs; images can be added as a poster below.</p>
        </fieldset>

        <fieldset>
          <legend>Poster (optional)</legend>
          {(posterPreview || (original?.poster_url && !removePoster)) && (
            <div className="poster-edit">
              {posterPreview ? (
                <img src={posterPreview} alt="New poster preview" className="detail-poster" />
              ) : (
                <PosterImage path={original.poster_url} alt="Current poster" className="detail-poster" />
              )}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => {
                setPosterFile(null);
                setPosterPreview(null);
                setRemovePoster(Boolean(original?.poster_url));
              }}>
                Remove poster
              </button>
            </div>
          )}
          <label htmlFor="poster">Upload an image</label>
          <input id="poster" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={choosePoster}
            aria-describedby="poster-help" />
          <p id="poster-help" className="muted small-note">JPG, PNG, WebP or GIF, up to 2 MB. Shown on the card and the announcement page.</p>
          {posterError && <p className="field-error" role="alert">{posterError}</p>}
        </fieldset>

        <fieldset>
          <legend>Registration form (optional)</legend>
          <label className="switch-row">
            <input type="checkbox" checked={form.registration_enabled}
              onChange={(e) => set("registration_enabled", e.target.checked)} />
            Collect registrations in KBU Connect with my own form
          </label>
          {form.registration_enabled && (
            <>
              <p className="muted small-note">
                Students fill this in on the announcement page (answers are pre-filled from their profile where possible).
                The form closes automatically at the registration deadline. You can view and download responses from the dashboard.
              </p>
              <FormBuilder fields={form.registration_fields} onChange={(v) => set("registration_fields", v)}
                error={errors.registration_fields} />

              <div className="after-reg-editor">
                <p className="picker-title">After registration (optional)</p>
                <p className="muted small-note">
                  Shown only to students after they register, e.g. a LINE group link or QR code.
                </p>
                <label htmlFor="after_registration_message">Message</label>
                <textarea id="after_registration_message" rows={2} maxLength={2000}
                  placeholder="e.g. Thanks for registering! Join our LINE group for updates."
                  value={form.after_registration_message} onChange={(e) => set("after_registration_message", e.target.value)} />
                <label htmlFor="after_registration_link">Link (e.g. LINE group invite)</label>
                <input id="after_registration_link" type="url" maxLength={500} placeholder="https://line.me/…"
                  value={form.after_registration_link} onChange={(e) => set("after_registration_link", e.target.value)}
                  aria-invalid={Boolean(errors.after_registration_link)} />
                {fieldError("after_registration_link")}
                {(qrPreview || (original?.after_registration?.image_url && !removeQr)) && (
                  <div className="poster-edit">
                    {qrPreview ? (
                      <img src={qrPreview} alt="New image preview" className="qr-image" />
                    ) : (
                      <PosterImage path={original.after_registration.image_url} alt="Current image" className="qr-image" />
                    )}
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => {
                      setQrFile(null);
                      setQrPreview(null);
                      setRemoveQr(Boolean(original?.after_registration?.image_url));
                    }}>
                      Remove image
                    </button>
                  </div>
                )}
                <label htmlFor="after_image">Image (e.g. LINE group QR code)</label>
                <input id="after_image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={chooseQr} />
                {qrError && <p className="field-error" role="alert">{qrError}</p>}
              </div>
            </>
          )}
        </fieldset>

        <label htmlFor="publisher_name">Publisher shown to students</label>
        <input id="publisher_name" maxLength={120} value={form.publisher_name} onChange={(e) => set("publisher_name", e.target.value)} />

        {isPublished && (
          <p className="callout" role="note">
            This post is live. Saving will <strong>not</strong> send a new “new announcement” notification. Students who saved it
            are notified only if the event date, deadline or location changes, and reminders are rescheduled automatically.
          </p>
        )}

        <div className="form-actions">
          {isEdit && (
            <button type="button" className="btn btn-danger-outline" onClick={() => setConfirmDelete(true)} disabled={Boolean(saving)}>
              Delete…
            </button>
          )}
          {isEdit && original?.status !== "draft" && (
            <button type="button" className="btn btn-danger-outline" onClick={() => setConfirmCancel(true)} disabled={Boolean(saving)}>
              Cancel announcement…
            </button>
          )}
          {!isPublished && (
            <>
              <button type="button" className="btn btn-outline" disabled={Boolean(saving)} onClick={() => submit("draft")}>
                {saving === "draft" ? "Saving…" : isEdit && original?.status !== "draft" ? "Save" : "Save draft"}
              </button>
              {(!isEdit || original?.status === "draft") && (
                <button type="button" className="btn btn-outline" disabled={Boolean(saving)} onClick={() => submit("preview")}>
                  {saving === "preview" ? "Saving…" : "Save & preview"}
                </button>
              )}
            </>
          )}
          <button type="submit" className="btn btn-primary" disabled={Boolean(saving)}>
            {isPublished ? (saving === "update" ? "Saving…" : "Save changes") : saving === "publish" ? "Publishing…" : "Publish →"}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmCancel}
        danger
        busy={saving === "cancel"}
        title="Cancel this announcement?"
        confirmLabel="Yes, cancel it"
        onClose={() => setConfirmCancel(false)}
        onConfirm={doCancel}
      >
        <p>Students who saved it get a cancellation notice, registration is disabled and pending email reminders stop. This cannot be undone.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDelete}
        danger
        busy={saving === "delete"}
        title="Delete this announcement?"
        confirmLabel="Yes, delete it"
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
      >
        <p>
          <strong>{original?.title}</strong>
        </p>
        <p>
          This permanently removes the announcement, its poster, registrations, saves and notifications. This cannot be
          undone. To keep a record, archive or cancel it instead.
        </p>
      </ConfirmDialog>
    </section>
  );
}
