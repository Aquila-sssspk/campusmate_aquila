import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { AUDIENCES, CATEGORIES } from "../../constants/options";
import { useToast } from "../../context/ToastContext";
import { todayISO } from "../../utils/format";

const EMPTY_FORM = {
  title: "",
  category: "academic",
  audience: "all",
  department: "University Administration",
  publish_date: todayISO(),
  content: "",
};

export default function AnnouncementFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const showToast = useToast();

  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(null); // "draft" | "published" | null

  useEffect(() => {
    if (!isEdit) {
      setForm({ ...EMPTY_FORM, publish_date: todayISO() });
      return undefined;
    }
    let active = true;
    setLoading(true);
    announcementsApi
      .get(id)
      .then((item) => {
        if (!active) return;
        setForm({
          title: item.title,
          category: item.category,
          audience: item.audience,
          department: item.department,
          publish_date: item.publish_date,
          content: item.content,
        });
      })
      .catch((err) => active && setLoadError(err))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id, isEdit]);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const save = async (status) => {
    setError("");
    if (!form.title.trim() || !form.content.trim() || !form.publish_date) {
      setError("Please complete the title, publication date and content.");
      return;
    }
    setSaving(status);
    const payload = { ...form, title: form.title.trim(), content: form.content.trim(), status };
    try {
      if (isEdit) await announcementsApi.update(id, payload);
      else await announcementsApi.create(payload);
      showToast(
        status === "published" ? "Announcement published successfully!" : "Announcement saved as draft.",
        "success"
      );
      navigate("/staff/announcements");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(null);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    save("published");
  };

  if (loading) return <Spinner />;
  if (loadError) return <ErrorState error={loadError} />;

  return (
    <section>
      <Link to="/staff/announcements" className="back-btn">
        ← Back to announcements
      </Link>
      <PageHeading
        eyebrow="CONTENT MANAGEMENT"
        title={isEdit ? "Edit announcement" : "Create announcement"}
        description="Share official information with students."
      />

      <form className="panel form-panel" onSubmit={handleSubmit} noValidate>
        {error && <div className="form-error" role="alert">{error}</div>}

        <label htmlFor="title">Announcement title</label>
        <input
          id="title"
          name="title"
          maxLength={200}
          placeholder="Enter announcement title"
          value={form.title}
          onChange={handleChange}
          required
        />

        <label htmlFor="category">Category</label>
        <select id="category" name="category" value={form.category} onChange={handleChange}>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        <label htmlFor="audience">Target audience</label>
        <select id="audience" name="audience" value={form.audience} onChange={handleChange}>
          {AUDIENCES.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>

        <label htmlFor="department">Department</label>
        <input
          id="department"
          name="department"
          maxLength={120}
          value={form.department}
          onChange={handleChange}
        />

        <label htmlFor="publish_date">Publication date</label>
        <input
          id="publish_date"
          name="publish_date"
          type="date"
          value={form.publish_date}
          onChange={handleChange}
          required
        />

        <label htmlFor="content">Announcement content</label>
        <textarea
          id="content"
          name="content"
          rows={8}
          placeholder="Write the official announcement here..."
          value={form.content}
          onChange={handleChange}
          required
        />

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={Boolean(saving)}
            onClick={() => save("draft")}
          >
            {saving === "draft" ? "Saving…" : "Save as draft"}
          </button>
          <button type="submit" className="btn btn-primary" disabled={Boolean(saving)}>
            {saving === "published" ? "Publishing…" : "Publish announcement →"}
          </button>
        </div>
      </form>
    </section>
  );
}
