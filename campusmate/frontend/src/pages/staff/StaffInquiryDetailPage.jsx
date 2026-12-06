import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { getErrorMessage } from "../../api/client";
import { inquiriesApi } from "../../api/inquiries";
import ErrorState from "../../components/ui/ErrorState";
import Spinner from "../../components/ui/Spinner";
import StatusBadge from "../../components/ui/StatusBadge";
import { INQUIRY_STATUSES } from "../../constants/options";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDate } from "../../utils/format";

export default function StaffInquiryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const { data: item, loading, error, reload } = useAsync(() => inquiriesApi.get(id), [id]);

  const [form, setForm] = useState({ status: "pending", response: "" });
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);

  // Pre-fill the form with the current status/response once loaded.
  useEffect(() => {
    if (item) {
      setForm({
        status: item.status === "open" ? "pending" : item.status,
        response: item.response || "",
      });
    }
  }, [item]);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.response.trim()) {
      setFormError("Please write a response first.");
      return;
    }
    setSending(true);
    try {
      await inquiriesApi.respond(id, { status: form.status, response: form.response.trim() });
      showToast("Response sent successfully!", "success");
      navigate("/staff/inquiries");
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <section>
      <Link to="/staff/inquiries" className="back-btn">
        ← Back to inquiries
      </Link>

      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {item && (
        <div className="ticket-detail">
          <div className="panel">
            <span className="eyebrow">INQUIRY {item.reference}</span>
            <h2>{item.subject}</h2>
            <StatusBadge status={item.status} label={item.status_display} />
            <p className="muted">
              {item.student_name} ({item.student_email}) · {formatDate(item.created_at)}
            </p>
            <div className="ticket-message">{item.message}</div>
            <p className="muted">Related announcement: {item.announcement_title || "General inquiry"}</p>
          </div>

          <form className="panel response-panel" onSubmit={handleSubmit} noValidate>
            <h2>Respond to student</h2>
            {item.responded_by_name && (
              <p className="response-meta">
                Last answered by {item.responded_by_name} on {formatDate(item.responded_at)}
              </p>
            )}

            {formError && <div className="form-error" role="alert">{formError}</div>}

            <label htmlFor="status">Inquiry status</label>
            <select id="status" name="status" value={form.status} onChange={handleChange}>
              {INQUIRY_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>

            <div className="response-box">
              <label htmlFor="response">Your response</label>
              <textarea
                id="response"
                name="response"
                rows={7}
                placeholder="Write your response here..."
                value={form.response}
                onChange={handleChange}
              />
              <button type="submit" className="btn btn-primary full-width" disabled={sending}>
                {sending ? "Sending…" : "Send response →"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
