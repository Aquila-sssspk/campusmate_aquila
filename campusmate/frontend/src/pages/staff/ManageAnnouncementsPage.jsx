import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Pagination from "../../components/ui/Pagination";
import Spinner from "../../components/ui/Spinner";
import StatusBadge from "../../components/ui/StatusBadge";
import { ANNOUNCEMENT_STATUSES } from "../../constants/options";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { useDebounce } from "../../hooks/useDebounce";
import { formatDate } from "../../utils/format";

const PAGE_SIZE = 10;

export default function ManageAnnouncementsPage() {
  const showToast = useToast();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [deletingId, setDeletingId] = useState(null);
  const debouncedSearch = useDebounce(search);

  useEffect(() => setPage(1), [debouncedSearch, status]);

  const { data, loading, error, reload } = useAsync(
    () => announcementsApi.list({ search: debouncedSearch, status, page, page_size: PAGE_SIZE }),
    [debouncedSearch, status, page]
  );

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
    setDeletingId(item.id);
    try {
      await announcementsApi.remove(item.id);
      showToast("Announcement deleted.");
      // Step back a page if we just removed the last row on this page.
      if (data.results.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section>
      <PageHeading
        eyebrow="CONTENT MANAGEMENT"
        title="Manage announcements"
        description="Create, edit, and organize university notices."
        action={
          <Link to="/staff/announcements/new" className="btn btn-primary">
            + New announcement
          </Link>
        }
      />

      <div className="filter-panel">
        <input
          type="search"
          placeholder="⌕ Search announcements..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search announcements"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="all">All statuses</option>
          {ANNOUNCEMENT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="panel">
        {loading && !data && <Spinner />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && data.results.length === 0 && <EmptyState>No announcements found.</EmptyState>}

        {data && data.results.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ANNOUNCEMENT</th>
                  <th>CATEGORY</th>
                  <th>AUDIENCE</th>
                  <th>STATUS</th>
                  <th>DATE</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.title}</strong>
                    </td>
                    <td>{item.category_display}</td>
                    <td>{item.audience_display}</td>
                    <td>
                      <StatusBadge status={item.status} label={item.status_display} />
                    </td>
                    <td>{formatDate(item.publish_date)}</td>
                    <td>
                      <Link to={`/staff/announcements/${item.id}/edit`} className="table-action">
                        Edit
                      </Link>
                      <button
                        type="button"
                        className="table-action danger"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item)}
                      >
                        {deletingId === item.id ? "Deleting…" : "Delete"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && <Pagination page={page} count={data.count} pageSize={PAGE_SIZE} onChange={setPage} />}
      </div>
    </section>
  );
}
