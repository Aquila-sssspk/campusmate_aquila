import { useEffect, useState } from "react";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useMeta } from "../../hooks/useMeta";
import { formatDateTime } from "../../utils/format";
import AfterRegistration from "./AfterRegistration";

const INPUT_TYPES = { text: "text", email: "email", tel: "tel", number: "text" };

/** Suggest answers from the student's profile for common field names. */
function prefill(fields, user, meta) {
  const deptLabel = meta?.faculties.flatMap((f) => f.departments).find((d) => d.value === user.department)?.label;
  const facultyLabel = meta?.faculties.find((f) => f.value === user.faculty)?.label;
  const out = {};
  for (const f of fields) {
    const k = f.key;
    let v = "";
    if (/name/.test(k)) v = user.display_name;
    else if (/student_?id|^id$/.test(k)) v = user.student_id;
    else if (/email/.test(k)) v = user.email;
    else if (/year/.test(k)) v = user.year_of_study ? String(user.year_of_study) : "";
    else if (/major|department/.test(k)) v = deptLabel || "";
    else if (/faculty/.test(k)) v = facultyLabel || "";
    if (f.type === "select" && !f.options.includes(v)) v = "";
    out[k] = v || "";
  }
  return out;
}

export default function RegistrationForm({ announcement, onChange }) {
  const { user } = useAuth();
  const { meta } = useMeta();
  const showToast = useToast();
  const fields = announcement.registration_fields || [];
  const [existing, setExisting] = useState(null);
  const [answers, setAnswers] = useState(null);
  const [errors, setErrors] = useState({});
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!meta) return undefined; // wait for faculty/department labels used in prefill
    let active = true;
    announcementsApi
      .myRegistration(announcement.id)
      .then((r) => {
        if (!active) return;
        setExisting(r.answers ? r : null);
        setAnswers(r.answers || prefill(fields, user, meta));
      })
      .catch(() => active && setAnswers(prefill(fields, user, meta)));
    return () => {
      active = false;
    };
  }, [announcement.id, meta]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!answers) return null;
  const open = announcement.registration_open;

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setBusy(true);
    try {
      await announcementsApi.register(announcement.id, answers);
      setExisting({ answers, submitted_at: new Date().toISOString() });
      setEditing(false);
      showToast("You're registered! It's also in your Saved list.", "success");
      window.scrollTo({ top: document.getElementById("reg-title")?.offsetTop || 0, behavior: "smooth" });
      onChange?.();
    } catch (err) {
      const fieldErrors = err.response?.data?.answers;
      if (fieldErrors && typeof fieldErrors === "object") setErrors(fieldErrors);
      else {
        showToast(getErrorMessage(err), "error");
        onChange?.(); // e.g. it just became full: refresh seats
      }
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    setBusy(true);
    try {
      await announcementsApi.withdraw(announcement.id);
      setExisting(null);
      showToast("Your registration was withdrawn.");
      onChange?.();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  if (existing && !editing) {
    return (
      <section className="reg-form-panel registered" aria-labelledby="reg-title">
        <h2 id="reg-title">✓ You're registered</h2>
        <p className="muted">Submitted {formatDateTime(existing.submitted_at)}</p>
        <AfterRegistration info={announcement.after_registration} />
        <dl className="reg-answers">
          {fields.map((f) => (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd>{existing.answers[f.key] || "—"}</dd>
            </div>
          ))}
        </dl>
        {open && (
          <div className="form-actions left">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(true)}>Edit answers</button>
            <button type="button" className="btn btn-danger-outline btn-sm" onClick={withdraw} disabled={busy}>Withdraw</button>
          </div>
        )}
      </section>
    );
  }

  if (open && announcement.seats_left === 0 && !existing) {
    return (
      <section className="reg-form-panel closed">
        <h2 id="reg-title">This activity is full</h2>
        <p className="muted">All {announcement.seat_limit} seats have been taken. Save it to hear about changes.</p>
      </section>
    );
  }

  if (!open) {
    return (
      <section className="reg-form-panel closed">
        <h2>Registration closed</h2>
        <p className="muted">This form no longer accepts responses.</p>
      </section>
    );
  }

  return (
    <form className="reg-form-panel form-panel" onSubmit={submit} noValidate aria-labelledby="reg-title">
      <h2 id="reg-title">Register for this activity</h2>
      <p className="muted small-note">We filled in what we know from your profile. Please check it. * = required.</p>
      {fields.map((f) => {
        const id = `reg-${f.key}`;
        const common = {
          id,
          value: answers[f.key] || "",
          onChange: (e) => setAnswers((a) => ({ ...a, [f.key]: e.target.value })),
          required: f.required,
          "aria-invalid": Boolean(errors[f.key]),
          "aria-describedby": errors[f.key] ? `${id}-error` : undefined,
        };
        return (
          <div key={f.key}>
            <label htmlFor={id}>
              {f.label}
              {f.required ? " *" : ""}
            </label>
            {f.type === "select" ? (
              <select {...common}>
                <option value="">Select…</option>
                {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : f.type === "textarea" ? (
              <textarea rows={3} maxLength={1000} {...common} />
            ) : (
              <input type={INPUT_TYPES[f.type] || "text"} inputMode={f.type === "number" ? "decimal" : undefined} maxLength={1000} {...common} />
            )}
            {errors[f.key] && <p className="field-error" id={`${id}-error`} role="alert">{errors[f.key]}</p>}
          </div>
        );
      })}
      <div className="form-actions left">
        {editing && <button type="button" className="btn btn-outline" onClick={() => setEditing(false)}>Cancel</button>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Submitting…" : existing ? "Update registration" : "Submit registration"}</button>
      </div>
    </form>
  );
}
