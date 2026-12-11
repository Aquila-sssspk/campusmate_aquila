import { useState } from "react";

import { getErrorMessage } from "../../api/client";
import PageHeading from "../../components/ui/PageHeading";
import { CATEGORIES, isPublisher, YEARS } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useMeta } from "../../hooks/useMeta";
import { initials } from "../../utils/format";

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const showToast = useToast();
  const { meta } = useMeta();
  const student = !isPublisher(user);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    first_name: user.first_name,
    last_name: user.last_name,
    faculty: user.faculty || "",
    department: user.department || "",
    year_of_study: user.year_of_study || "",
    followed_categories: user.followed_categories || [],
    email_reminders: user.email_reminders,
    office: user.office || "",
  });

  const faculty = meta?.faculties.find((f) => f.value === form.faculty);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggleCategory = (value) =>
    set(
      "followed_categories",
      form.followed_categories.includes(value)
        ? form.followed_categories.filter((c) => c !== value)
        : [...form.followed_categories, value]
    );

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    const payload = { first_name: form.first_name.trim(), last_name: form.last_name.trim() };
    if (student) {
      Object.assign(payload, {
        faculty: form.faculty,
        department: form.department,
        year_of_study: form.year_of_study ? Number(form.year_of_study) : null,
        followed_categories: form.followed_categories,
        email_reminders: form.email_reminders,
      });
    } else {
      payload.office = form.office.trim();
    }
    try {
      const before = user.email_reminders;
      await updateProfile(payload);
      showToast(
        student && before && !form.email_reminders
          ? "Profile saved. Pending email reminders were cancelled."
          : "Profile saved.",
        "success"
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <PageHeading eyebrow="ACCOUNT" title="Profile" description="Your details help us show relevant announcements." />

      <form className="panel form-panel profile-form" onSubmit={handleSave} noValidate>
        <div className="profile-head">
          <div className="avatar large" aria-hidden="true">{initials(user.display_name)}</div>
          <div>
            <h2>{user.display_name}</h2>
            <p className="muted">
              {user.email} · {user.role_display}
            </p>
          </div>
        </div>

        {error && <div className="form-error" role="alert">{error}</div>}

        <div className="form-row">
          <div>
            <label htmlFor="first_name">First name</label>
            <input id="first_name" value={form.first_name} onChange={(e) => set("first_name", e.target.value)} />
          </div>
          <div>
            <label htmlFor="last_name">Last name</label>
            <input id="last_name" value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
          </div>
        </div>

        {student ? (
          <>
            <fieldset>
              <legend>Study details</legend>
              <p className="muted small-note">{meta?.sample_data_notice}</p>
              <label htmlFor="faculty">Faculty</label>
              <select
                id="faculty"
                value={form.faculty}
                onChange={(e) => setForm((f) => ({ ...f, faculty: e.target.value, department: "" }))}
              >
                <option value="">Select faculty</option>
                {meta?.faculties.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
              <label htmlFor="department">Department</label>
              <select
                id="department"
                value={form.department}
                onChange={(e) => set("department", e.target.value)}
                disabled={!faculty}
              >
                <option value="">{faculty ? "Select department" : "Select a faculty first"}</option>
                {faculty?.departments.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
              <label htmlFor="year">Year of study</label>
              <select id="year" value={form.year_of_study} onChange={(e) => set("year_of_study", e.target.value)}>
                <option value="">Select year</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>Year {y}</option>
                ))}
              </select>
            </fieldset>

            <fieldset>
              <legend>Followed categories</legend>
              <p className="muted small-note">
                Followed categories appear first in “For you”. Relevant academic notices are never hidden.
              </p>
              <div className="chip-group">
                {CATEGORIES.map((c) => (
                  <label key={c.value} className={`chip${form.followed_categories.includes(c.value) ? " on" : ""}`}>
                    <input
                      type="checkbox"
                      checked={form.followed_categories.includes(c.value)}
                      onChange={() => toggleCategory(c.value)}
                    />
                    {c.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend>Reminders</legend>
              <label className="switch-row">
                <input
                  type="checkbox"
                  checked={form.email_reminders}
                  onChange={(e) => set("email_reminders", e.target.checked)}
                />
                Email me 24 hours before registration closes for announcements I save
              </label>
            </fieldset>
          </>
        ) : (
          <>
            <label htmlFor="office">Publishing office</label>
            <input
              id="office"
              value={form.office}
              placeholder="e.g. Sample Student Affairs Office"
              onChange={(e) => set("office", e.target.value)}
            />
            <p className="muted small-note">Shown as the publisher on new announcements.</p>
          </>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </button>
        </div>
      </form>
    </section>
  );
}
