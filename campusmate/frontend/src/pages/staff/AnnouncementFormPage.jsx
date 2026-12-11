import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { CATEGORIES, YEARS } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useMeta } from "../../hooks/useMeta";
import { fromBangkokInput, toBangkokInput } from "../../utils/format";

const EMPTY_FORM = {
  title: "",
  description: "",
  category: "general",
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
};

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
  if (form.action_label && !form.action_url) errors.action_url = "Add a link for the action button.";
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

  const payload = () => ({
    ...form,
    title: form.title.trim(),
    description: form.description.trim(),
    location: form.location.trim(),
    action_label: form.action_label.trim(),
    action_url: form.action_url.trim(),
    event_at: fromBangkokInput(form.event_at),
    registration_deadline: fromBangkokInput(form.registration_deadline),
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
          <p className="muted small-note">No file uploads in this version: link to documents instead.</p>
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
    </section>
  );
}
