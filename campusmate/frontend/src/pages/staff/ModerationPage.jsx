import { useState } from "react";
import { Link } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDateTime, relativeTime } from "../../utils/format";

export default function ModerationPage() {
  const showToast = useToast();
  const { data, loading, error, reload } = useAsync(() => announcementsApi.moderation(), []);
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      showToast(msg, "success");
      reload();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    if (reason.trim().length < 5) {
      setReasonError("Give a reason (at least 5 characters). The author sees it.");
      return;
    }
    await run(() => announcementsApi.takeDown(target.id, reason.trim()), "Post removed. The author was notified.");
    setTarget(null);
  };

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <section>
      <PageHeading
        eyebrow="ADMIN"
        title="Moderation"
        description="Posts students reported, and posts you removed. Removing hides a post from every student and tells its author why."
      />

      <h2 className="section-title">Reported posts ({data.reported.length})</h2>
      {data.reported.length === 0 && <EmptyState title="No open reports">Student reports will appear here.</EmptyState>}
      <div className="mod-list">
        {data.reported.map(({ announcement: a, reports }) => (
          <article key={a.id} className="panel mod-item">
            <div className="mod-head">
              <div>
                <Link to={`/announcements/${a.id}`}><strong>{a.title}</strong></Link>
                <p className="muted small-note">{a.publisher} · {a.status_display}</p>
              </div>
              <span className="reg-badge reg-cancelled">{reports.length} report{reports.length === 1 ? "" : "s"}</span>
            </div>
            <ul className="mod-reports">
              {reports.map((r) => (
                <li key={r.id}>
                  “{r.reason}” <small className="muted">· {r.by} · {relativeTime(r.created_at)}</small>
                </li>
              ))}
            </ul>
            <div className="form-actions left">
              <button type="button" className="btn btn-danger-outline btn-sm" disabled={busy || Boolean(a.removed_at)}
                onClick={() => { setTarget(a); setReason(""); setReasonError(""); }}>
                Remove post
              </button>
              <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                onClick={() => run(() => announcementsApi.dismissReports(a.id), "Reports dismissed. The post stays up.")}>
                Dismiss reports
              </button>
            </div>
          </article>
        ))}
      </div>

      <h2 className="section-title">Removed posts ({data.removed.length})</h2>
      {data.removed.length === 0 && <EmptyState title="Nothing removed" />}
      <div className="mod-list">
        {data.removed.map((a) => (
          <article key={a.id} className="panel mod-item">
            <div className="mod-head">
              <div>
                <Link to={`/announcements/${a.id}`}><strong>{a.title}</strong></Link>
                <p className="muted small-note">
                  Removed {formatDateTime(a.removed_at)} · Reason: {a.removal_reason || "none given"}
                </p>
              </div>
              <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                onClick={() => run(() => announcementsApi.restore(a.id), "Post restored.")}>
                Restore
              </button>
            </div>
          </article>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(target)}
        title="Remove this post?"
        confirmLabel="Remove post"
        danger
        busy={busy}
        onConfirm={confirmRemove}
        onClose={() => setTarget(null)}
      >
        <p><strong>{target?.title}</strong></p>
        <label htmlFor="mod-reason">Reason (shown to the author)</label>
        <textarea id="mod-reason" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)}
          aria-invalid={Boolean(reasonError)} />
        {reasonError && <p className="field-error" role="alert">{reasonError}</p>}
      </ConfirmDialog>
    </section>
  );
}
