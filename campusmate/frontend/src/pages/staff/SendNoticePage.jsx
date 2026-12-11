import { useState } from "react";

import { campusApi } from "../../api/campus";
import { getErrorMessage } from "../../api/client";
import EmptyState from "../../components/ui/EmptyState";
import PageHeading from "../../components/ui/PageHeading";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDateTime, fromBangkokInput } from "../../utils/format";

const EMPTY = { title: "", message: "", deadline: "", action_required: true };

export default function SendNoticePage() {
  const showToast = useToast();
  const sent = useAsync(() => campusApi.notices(), []);
  const [sid, setSid] = useState("");
  const [student, setStudent] = useState(null);
  const [lookupError, setLookupError] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const lookup = async (e) => {
    e.preventDefault();
    setLookupError("");
    setStudent(null);
    try {
      setStudent(await campusApi.lookupStudent(sid.trim()));
    } catch (err) {
      setLookupError(err.response?.status === 404 ? "No student with that ID." : getErrorMessage(err));
    }
  };

  const send = async (e) => {
    e.preventDefault();
    setError("");
    if (form.title.trim().length < 3 || !form.message.trim()) {
      setError("Add a title and a message.");
      return;
    }
    setBusy(true);
    try {
      await campusApi.sendNotice({
        student_id: student.student_id,
        title: form.title.trim(),
        message: form.message.trim(),
        deadline: fromBangkokInput(form.deadline),
        action_required: form.action_required,
      });
      showToast(`Notice sent to ${student.name}. They were notified in the app.`, "success");
      setForm(EMPTY);
      setStudent(null);
      setSid("");
      sent.reload();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <PageHeading
        eyebrow="PERSONAL MESSAGES"
        title="Private notices"
        description="Send a notice to one student, e.g. a missing document. It never appears in any feed."
      />

      <form className="panel form-panel" onSubmit={lookup}>
        <label htmlFor="sid">Student ID (exact)</label>
        <div className="inline-row">
          <input id="sid" value={sid} onChange={(e) => setSid(e.target.value)} placeholder="e.g. DEMO-6501" autoComplete="off" />
          <button type="submit" className="btn btn-outline" disabled={!sid.trim()}>Find student</button>
        </div>
        {lookupError && <p className="field-error" role="alert">{lookupError}</p>}
      </form>

      {student && (
        <form className="panel form-panel" onSubmit={send} noValidate>
          <div className="student-chip" aria-live="polite">
            <strong>{student.name}</strong> · {student.student_id} · {student.email}
            <br />
            <span className="muted">
              {[student.faculty, student.department, student.year_of_study && `Year ${student.year_of_study}`].filter(Boolean).join(" · ") || "Profile incomplete"}
            </span>
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label htmlFor="n-title">Title</label>
          <input id="n-title" maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <label htmlFor="n-message">Message</label>
          <textarea id="n-message" rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          <label htmlFor="n-deadline">Due date (optional, Bangkok time)</label>
          <input id="n-deadline" type="datetime-local" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
          <label className="switch-row">
            <input type="checkbox" checked={form.action_required} onChange={(e) => setForm({ ...form, action_required: e.target.checked })} />
            The student needs to do something (they can mark it as done)
          </label>
          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={() => setStudent(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Send private notice"}</button>
          </div>
        </form>
      )}

      <h2 className="section-title">Sent notices</h2>
      {sent.data && sent.data.results.length === 0 && <EmptyState title="Nothing sent yet" />}
      <div className="panel table-wrap">
        {sent.data?.results.length > 0 && (
          <table>
            <thead>
              <tr><th scope="col">Student</th><th scope="col">Title</th><th scope="col">Sent</th><th scope="col">Status</th></tr>
            </thead>
            <tbody>
              {sent.data.results.map((n) => (
                <tr key={n.id}>
                  <td>{n.recipient.name}<br /><small className="muted">{n.recipient.student_id}</small></td>
                  <td>{n.title}</td>
                  <td>{formatDateTime(n.created_at)}</td>
                  <td>
                    {n.completed_at ? <span className="reg-badge reg-open">Done</span>
                      : n.read_at ? <span className="reg-badge reg-closing_soon">Read</span>
                      : <span className="reg-badge reg-closed">Not read yet</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
