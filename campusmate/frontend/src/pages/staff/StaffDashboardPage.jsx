import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import RegistrationBadge from "../../components/announcements/RegistrationBadge";
import RelevanceBadge from "../../components/announcements/RelevanceBadge";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Pagination from "../../components/ui/Pagination";
import Spinner from "../../components/ui/Spinner";
import StatCard from "../../components/ui/StatCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { ANNOUNCEMENT_STATUSES, ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDateTime } from "../../utils/format";

const PAGE_SIZE = 20;

export default function StaffDashboardPage() {
  const { user } = useAuth();
  const showToast = useToast();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "published";
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState(null); // { item, action }
  const [busy, setBusy] = useState(false);

  const stats = useAsync(() => announcementsApi.stats(), []);
  const list = useAsync(() => announcementsApi.manage({ status, page, page_size: PAGE_SIZE }), [status, page]);

  const switchTab = (value) => {
    setPage(1);
    setParams({ status: value }, { replace: true });
  };

  const run = async (item, action) => {
    setBusy(true);
    try {
      await announcementsApi[action](item.id);
      const msg = {
        publish: "Published. Matching students were notified.",
        archive: "Archived. Students no longer see it in the feed.",
        cancel: "Cancelled. Students who saved it were notified and reminders stopped.",
        remove: "Announcement deleted.",
      }[action];
      showToast(msg, "success");
      setConfirm(null);
      list.reload();
      stats.reload();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <PageHeading
        eyebrow={user.role === ROLES.ADMIN ? "ADMIN · ALL ANNOUNCEMENTS" : "STAFF · YOUR ANNOUNCEMENTS"}
        title="Dashboard"
        description="Create, publish and track announcements."
        action={
          <Link to="/staff/announcements/new" className="btn btn-primary">
            + Create announcement
          </Link>
        }
      />

      <div className="stats-grid">
        {ANNOUNCEMENT_STATUSES.map((s) => (
          <StatCard key={s.value} label={s.label} value={stats.data?.[s.value]} />
        ))}
      </div>

      <div className="seg-tabs" role="tablist" aria-label="Announcement status">
        {ANNOUNCEMENT_STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="tab"
            aria-selected={status === s.value}
            className={`seg-tab${status === s.value ? " active" : ""}`}
            onClick={() => switchTab(s.value)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {list.loading && !list.data && <Spinner />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data && list.data.results.length === 0 && (
        <EmptyState title={`No ${status} announcements`}>
          {status === "draft" ? "Drafts you create will appear here." : "Nothing in this list yet."}
        </EmptyState>
      )}

      <div className="manage-list">
        {list.data?.results.map((item) => (
          <article key={item.id} className="panel manage-item">
            <div className="manage-main">
              <div className="card-badges">
                <StatusBadge status={item.status} label={item.status_display} />
                {item.pinned && <span className="pin-badge">📌 Pinned</span>}
                {item.removed_at && <span className="reg-badge reg-cancelled">Removed by admin</span>}
                {item.is_expired && !item.removed_at && <span className="status status-archived">Expired</span>}
                {item.open_reports > 0 && <span className="reg-badge reg-closing_soon">⚑ {item.open_reports} report{item.open_reports === 1 ? "" : "s"}</span>}
                <RelevanceBadge item={item} />
                <span className={`category-badge cat-${item.category}`}>{item.category_display}</span>
                <RegistrationBadge state={item.registration_state} />
              </div>
              <h3>
                <Link to={`/announcements/${item.id}`}>{item.title}</Link>
              </h3>
              <p className="muted">
                {item.audience_summary}
                {item.registration_deadline && ` · Deadline ${formatDateTime(item.registration_deadline)}`}
                {user.role === ROLES.ADMIN && ` · by ${item.created_by_name || "unknown"}`}
              </p>
              <dl className="metrics" aria-label="Engagement">
                <div><dt>Unique student views</dt><dd>{item.unique_views}</dd></div>
                <div><dt>Current saves</dt><dd>{item.current_saves}</dd></div>
                <div><dt>Link clicks</dt><dd>{item.link_clicks}</dd></div>
                {item.registration_enabled && (
                  <div>
                    <dt>Registrations</dt>
                    <dd>{item.registrations_count}{item.seat_limit ? ` / ${item.seat_limit} seats` : ""}</dd>
                  </div>
                )}
              </dl>
              {item.link_clicks > 0 && (
                <p className="muted small-note">Link clicks count clicks on the external link, not completed registrations.</p>
              )}
            </div>
            <div className="manage-actions">
              <Link to={`/announcements/${item.id}`} className="btn btn-outline btn-sm">
                {item.status === "draft" ? "Preview" : "View"}
              </Link>
              {item.status !== "cancelled" && (
                <Link to={`/staff/announcements/${item.id}/edit`} className="btn btn-outline btn-sm">Edit</Link>
              )}
              {(item.status === "draft" || item.status === "archived") && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setConfirm({ item, action: "publish" })}>
                  Publish
                </button>
              )}
              {item.status === "published" && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirm({ item, action: "archive" })}>
                  Archive
                </button>
              )}
              {item.registration_enabled && (
                <Link to={`/staff/announcements/${item.id}/responses`} className="btn btn-outline btn-sm">
                  Responses ({item.registrations_count})
                </Link>
              )}
              {item.status !== "cancelled" && item.status !== "draft" && (
                <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => setConfirm({ item, action: "cancel" })}>
                  Cancel
                </button>
              )}
              <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => setConfirm({ item, action: "remove" })}
                aria-label={`Delete ${item.title}`}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {list.data && <Pagination page={page} count={list.data.count} pageSize={PAGE_SIZE} onChange={setPage} />}

      <ConfirmDialog
        open={Boolean(confirm)}
        busy={busy}
        danger={confirm?.action === "cancel" || confirm?.action === "remove"}
        title={
          confirm?.action === "remove"
            ? "Delete this announcement?"
            : confirm?.action === "cancel"
            ? "Cancel this announcement?"
            : confirm?.action === "archive"
              ? "Archive this announcement?"
              : "Publish this announcement?"
        }
        confirmLabel={
          confirm?.action === "remove" ? "Yes, delete it" : confirm?.action === "cancel" ? "Yes, cancel it" : confirm?.action === "archive" ? "Archive" : "Publish"
        }
        onClose={() => setConfirm(null)}
        onConfirm={() => run(confirm.item, confirm.action)}
      >
        <p><strong>{confirm?.item.title}</strong></p>
        {confirm?.action === "cancel" && (
          <p>Students who saved it get a cancellation notice, registration is disabled and pending email reminders stop. This cannot be undone.</p>
        )}
        {confirm?.action === "remove" && (
          <p>This permanently removes the announcement with its poster, registrations, saves and notifications. This cannot be undone. Archive or cancel it instead if you want to keep a record.</p>
        )}
        {confirm?.action === "archive" && <p>It will disappear from student feeds. Pending reminders stop.</p>}
        {confirm?.action === "publish" && (
          <p>Matching students get an in-app notification the first time a post is published. Re-publishing never notifies twice.</p>
        )}
      </ConfirmDialog>
    </section>
  );
}
