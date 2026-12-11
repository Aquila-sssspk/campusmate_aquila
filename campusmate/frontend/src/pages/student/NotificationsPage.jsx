import { Link } from "react-router-dom";

import { notificationsApi } from "../../api/notifications";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { useUnread } from "../../context/UnreadContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDateTime, relativeTime } from "../../utils/format";

const ICONS = { new: "🆕", updated: "✏️", cancelled: "⛔", notice: "✉️" };

export default function NotificationsPage() {
  const { refresh } = useUnread();
  const { data, loading, error, reload, setData } = useAsync(
    () => notificationsApi.list({ page_size: 50 }),
    []
  );

  const markRead = async (n) => {
    if (n.is_read) return;
    setData((d) => ({
      ...d,
      unread: Math.max(0, d.unread - 1),
      results: d.results.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)),
    }));
    await notificationsApi.markRead(n.id).catch(() => {});
    refresh();
  };

  const markAll = async () => {
    await notificationsApi.markAllRead();
    await reload();
    refresh();
  };

  return (
    <section>
      <PageHeading
        eyebrow="INBOX"
        title="Notifications"
        description="New announcements for you, and changes to posts you saved."
        action={
          data?.unread > 0 && (
            <button type="button" className="btn btn-outline" onClick={markAll}>
              Mark all as read
            </button>
          )
        }
      />
      {loading && !data && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState title="You're all caught up">Notifications about announcements will appear here.</EmptyState>
      )}
      <ul className="notification-list">
        {data?.results.map((n) => (
          <li key={n.id} className={`notification-item${n.is_read ? "" : " unread"}`}>
            <span className="notification-icon" aria-hidden="true">{ICONS[n.type] || "•"}</span>
            <div className="notification-body">
              {n.announcement ? (
                <Link to={`/announcements/${n.announcement}`} onClick={() => markRead(n)}>
                  <strong>{n.title}</strong>
                </Link>
              ) : n.type === "notice" ? (
                <Link to="/notices" onClick={() => markRead(n)}>
                  <strong>{n.title}</strong>
                </Link>
              ) : (
                <strong>{n.title}</strong>
              )}
              <p>{n.body}</p>
              <small className="muted" title={formatDateTime(n.created_at)}>
                {relativeTime(n.created_at)}
                {!n.is_read && <span className="sr-only"> · unread</span>}
              </small>
            </div>
            {!n.is_read && (
              <button type="button" className="text-btn" onClick={() => markRead(n)}>
                Mark read
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
