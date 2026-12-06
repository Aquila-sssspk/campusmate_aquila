import { useState } from "react";

import { getErrorMessage } from "../../api/client";
import PageHeading from "../../components/ui/PageHeading";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { formatDate, initials } from "../../utils/format";

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const showToast = useToast();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ first_name: user.first_name, last_name: user.last_name });

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await updateProfile({ first_name: form.first_name.trim(), last_name: form.last_name.trim() });
      showToast("Profile updated.", "success");
      setEditing(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <PageHeading
        eyebrow="ACCOUNT SETTINGS"
        title="My profile"
        description="View your CampusMate account information."
      />

      <div className="panel profile-panel">
        <div className="avatar large">{initials(user.display_name)}</div>
        <h2>{user.display_name}</h2>
        <p className="muted">{user.email}</p>
        <span className="category-badge">{user.role_display}</span>
        {user.student_id && <p className="muted">Student ID: {user.student_id}</p>}
        <p className="muted">Member since {formatDate(user.date_joined)}</p>

        {editing ? (
          <form className="form-panel" onSubmit={handleSave} style={{ textAlign: "left", marginTop: 20 }}>
            {error && <div className="form-error">{error}</div>}
            <label htmlFor="first_name">First name</label>
            <input
              id="first_name"
              value={form.first_name}
              onChange={(e) => setForm({ ...form, first_name: e.target.value })}
            />
            <label htmlFor="last_name">Last name</label>
            <input
              id="last_name"
              value={form.last_name}
              onChange={(e) => setForm({ ...form, last_name: e.target.value })}
            />
            <div className="form-actions">
              <button type="button" className="btn btn-outline" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="btn btn-outline"
            style={{ marginTop: 20 }}
            onClick={() => setEditing(true)}
          >
            Edit name
          </button>
        )}
      </div>
    </section>
  );
}
