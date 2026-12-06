import { useState } from "react";
import { Link } from "react-router-dom";

import { inquiriesApi } from "../../api/inquiries";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import InquiryRow from "../../components/ui/InquiryRow";
import PageHeading from "../../components/ui/PageHeading";
import Pagination from "../../components/ui/Pagination";
import Spinner from "../../components/ui/Spinner";
import StatCard from "../../components/ui/StatCard";
import { useAsync } from "../../hooks/useAsync";

const PAGE_SIZE = 10;

export default function MyInquiriesPage() {
  const [page, setPage] = useState(1);
  const stats = useAsync(() => inquiriesApi.stats(), []);
  const list = useAsync(() => inquiriesApi.list({ page, page_size: PAGE_SIZE }), [page]);

  return (
    <section>
      <PageHeading
        eyebrow="STUDENT SUPPORT"
        title="My inquiries"
        description="View your questions and track their progress."
        action={
          <Link to="/inquiries/new" className="btn btn-primary">
            + New inquiry
          </Link>
        }
      />

      <div className="stats-grid">
        <StatCard label="Total inquiries" value={stats.data?.total} />
        <StatCard label="Open" value={stats.data?.open} />
        <StatCard label="Pending" value={stats.data?.pending} />
        <StatCard label="Resolved" value={stats.data?.resolved} />
      </div>

      <div className="panel">
        <div className="section-heading">
          <div>
            <h2>Inquiry history</h2>
            <p>All your submitted questions.</p>
          </div>
        </div>

        {list.loading && !list.data && <Spinner />}
        {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
        {list.data && list.data.results.length === 0 && (
          <EmptyState title="No inquiries yet">Your submitted questions will appear here.</EmptyState>
        )}
        {list.data?.results.map((inquiry) => (
          <InquiryRow key={inquiry.id} inquiry={inquiry} to={`/inquiries/${inquiry.id}`} />
        ))}

        {list.data && (
          <Pagination page={page} count={list.data.count} pageSize={PAGE_SIZE} onChange={setPage} />
        )}
      </div>
    </section>
  );
}
