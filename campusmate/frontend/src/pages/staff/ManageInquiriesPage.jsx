import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { inquiriesApi } from "../../api/inquiries";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Pagination from "../../components/ui/Pagination";
import Spinner from "../../components/ui/Spinner";
import StatusBadge from "../../components/ui/StatusBadge";
import { INQUIRY_STATUSES } from "../../constants/options";
import { useAsync } from "../../hooks/useAsync";
import { useDebounce } from "../../hooks/useDebounce";
import { formatDate } from "../../utils/format";

const PAGE_SIZE = 10;

export default function ManageInquiriesPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  useEffect(() => setPage(1), [debouncedSearch, status]);

  const { data, loading, error, reload } = useAsync(
    () => inquiriesApi.list({ search: debouncedSearch, status, page, page_size: PAGE_SIZE }),
    [debouncedSearch, status, page]
  );

  return (
    <section>
      <PageHeading
        eyebrow="STUDENT SUPPORT"
        title="Inquiry management"
        description="Review and respond to student questions."
      />

      <div className="filter-panel">
        <input
          type="search"
          placeholder="⌕ Search student or subject..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search inquiries"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="all">All statuses</option>
          {INQUIRY_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="panel">
        {loading && !data && <Spinner />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && data.results.length === 0 && <EmptyState>No inquiries found.</EmptyState>}

        {data && data.results.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>REFERENCE</th>
                  <th>STUDENT</th>
                  <th>SUBJECT</th>
                  <th>DATE</th>
                  <th>STATUS</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((item) => (
                  <tr key={item.id}>
                    <td>{item.reference}</td>
                    <td>
                      <strong>{item.student_name}</strong>
                    </td>
                    <td>{item.subject}</td>
                    <td>{formatDate(item.created_at)}</td>
                    <td>
                      <StatusBadge status={item.status} label={item.status_display} />
                    </td>
                    <td>
                      <Link to={`/staff/inquiries/${item.id}`} className="table-action">
                        View / Reply →
                      </Link>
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
