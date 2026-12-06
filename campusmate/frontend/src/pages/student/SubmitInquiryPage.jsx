import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import { inquiriesApi } from "../../api/inquiries";
import PageHeading from "../../components/ui/PageHeading";
import { useToast } from "../../context/ToastContext";

export default function SubmitInquiryPage() {
  const [searchParams] = useSearchParams();
  const announcementId = searchParams.get("announcement");
  const navigate = useNavigate();
  const showToast = useToast();

  const [announcement, setAnnouncement] = useState(null);
  const [form, setForm] = useState({ subject: "", message: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Load the related announcement (if any) and pre-fill the subject.
  useEffect(() => {
    if (!announcementId) return undefined;
    let active = true;
    announcementsApi
      .get(announcementId)
      .then((item) => {
        if (!active) return;
        setAnnouncement(item);
        setForm((prev) => ({ ...prev, subject: prev.subject || item.title }));
      })
      .catch(() => active && setAnnouncement(null));
    return () => {
      active = false;
    };
  }, [announcementId]);

  const backTo = announcement ? `/announcements/${announcement.id}` : "/inquiries";

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.subject.trim() || !form.message.trim()) {
      setError("Please complete all required fields.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await inquiriesApi.create({
        subject: form.subject.trim(),
        message: form.message.trim(),
        announcement: announcement?.id ?? null,
      });
      showToast(`Inquiry ${created.reference} submitted successfully!`, "success");
      navigate(`/inquiries/${created.id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section>
      <Link to={backTo} className="back-btn">
        ← Back
      </Link>
      <div className="form-layout">
        <PageHeading
          eyebrow="STUDENT SUPPORT"
          title="Ask a question"
          description="Send your question to the university administration."
        />

        <form className="panel form-panel" onSubmit={handleSubmit} noValidate>
          <div className="related-notice">
            <span>RELATED ANNOUNCEMENT</span>
            <strong>{announcement?.title || "General university inquiry"}</strong>
          </div>

          {error && <div className="form-error" role="alert">{error}</div>}

          <label htmlFor="subject">Subject</label>
          <input
            id="subject"
            name="subject"
            maxLength={200}
            placeholder="What is your question about?"
            value={form.subject}
            onChange={handleChange}
            required
          />

          <label htmlFor="message">Your question</label>
          <textarea
            id="message"
            name="message"
            rows={6}
            placeholder="Describe your question in detail..."
            value={form.message}
            onChange={handleChange}
            required
          />

          <div className="form-actions">
            <Link to={backTo} className="btn btn-outline">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Submitting…" : "Submit inquiry →"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
