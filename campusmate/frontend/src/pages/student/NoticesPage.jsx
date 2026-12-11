import { useState } from "react";

import { campusApi } from "../../api/campus";
import { getErrorMessage } from "../../api/client";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDateTime, relativeTime } from "../../utils/format";

/** The signed-in student's own private notices (the API only returns their own). */
export function NoticeList({ onChange }) {
  const showToast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => campusApi.notices(), []);
  const [busy, setBusy] = useState(null);

  const replace = (n) => {
    setData((d) => ({ ...d, results: d.results.map((x) => (x.id === n.id ? n : x)) }));
    onChange?.();
  };

  const open = async (n) => {
    if (!n.read_at) replace(await campusApi.readNotice(n.id).catch(() => n));
  };
  const toggle = async (n) => {
    setBusy(n.id);
    try {
      const updated = await campusApi.toggleDone(n.id);
      replace(updated);
      showToast(updated.completed_at ? "Marked as done." : "Marked as not done.", "success");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {loading && !data && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState title="No private notices">If an office needs something from you, it will appear here.</EmptyState>
      )}
      <div className="notice-list">
        {data?.results.map((n) => {
          const overdue = n.deadline && !n.completed_at && new Date(n.deadline) < new Date();
          return (
            <details key={n.id} className={`panel notice-item${n.read_at ? "" : " unread"}${n.completed_at ? " done" : ""}`}
              onToggle={(e) => e.currentTarget.open && open(n)}>
              <summary>
                <span className="notice-head">
                  <strong>{n.title}</strong>
                  <small className="muted">{n.sender_name} · {relativeTime(n.created_at)}</small>
                </span>
                <span className="card-badges">
                  {!n.read_at && <span className="status status-published">New</span>}
                  {n.action_required && !n.completed_at && <span className="reg-badge reg-closing_soon">Action required</span>}
                  {n.completed_at && <span className="reg-badge reg-open">✓ Done</span>}
                  {overdue && <span className="reg-badge reg-cancelled">Overdue</span>}
                </span>
              </summary>
              <div className="notice-body">{n.message}</div>
              {n.deadline && <p className="deadline-line">⏰ <strong>Due</strong> {formatDateTime(n.deadline)}</p>}
              {n.action_required && (
                <button type="button" className={`btn btn-sm ${n.completed_at ? "btn-outline" : "btn-primary"}`}
                  onClick={() => toggle(n)} disabled={busy === n.id}>
                  {n.completed_at ? "Mark as not done" : "Mark as done"}
                </button>
              )}
            </details>
          );
        })}
      </div>
    </>
  );
}

export default function NoticesPage() {
  return (
    <section>
      <PageHeading
        eyebrow="ONLY FOR YOU"
        title="Private notices"
        description="Personal messages from university offices. Only you and the sending office can see them."
      />
      <NoticeList />
    </section>
  );
}
