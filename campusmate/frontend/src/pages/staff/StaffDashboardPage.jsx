import { Link } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { inquiriesApi } from "../../api/inquiries";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import InquiryRow from "../../components/ui/InquiryRow";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import StatCard from "../../components/ui/StatCard";
import { useAsync } from "../../hooks/useAsync";

export default function StaffDashboardPage() {
  const annStats = useAsync(() => announcementsApi.stats(), []);
  const inqStats = useAsync(() => inquiriesApi.stats(), []);
  const recent = useAsync(() => inquiriesApi.list({ page_size: 5 }), []);

  return (
    <section>
      <PageHeading
        eyebrow="ADMINISTRATION PORTAL"
        title="Staff dashboard"
        description="Manage university communication in one place."
        action={
          <Link to="/staff/announcements/new" className="btn btn-primary">
            + Create announcement
          </Link>
        }
      />

      <div className="stats-grid">
        <StatCard label="Total announcements" value={annStats.data?.total} hint="All notices" />
        <StatCard label="Published" value={annStats.data?.published} hint="Visible to students" />
        <StatCard label="New inquiries" value={inqStats.data?.open} hint="Awaiting review" />
        <StatCard label="Pending inquiries" value={inqStats.data?.pending} hint="In progress" />
      </div>

      <div className="content-grid">
        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Recent inquiries</h2>
              <p>Student questions requiring attention.</p>
            </div>
            <Link to="/staff/inquiries" className="text-btn">
              View all →
            </Link>
          </div>
          {recent.loading && <Spinner />}
          {recent.error && <ErrorState error={recent.error} onRetry={recent.reload} />}
          {recent.data && recent.data.results.length === 0 && (
            <EmptyState>No inquiries available.</EmptyState>
          )}
          {recent.data?.results.map((inquiry) => (
            <InquiryRow
              key={inquiry.id}
              inquiry={inquiry}
              to={`/staff/inquiries/${inquiry.id}`}
              showStudent
            />
          ))}
        </div>

        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Quick actions</h2>
              <p>Manage your campus updates.</p>
            </div>
          </div>
          <Link to="/staff/announcements/new" className="action-row">
            ＋ Create announcement <span>→</span>
          </Link>
          <Link to="/staff/announcements" className="action-row">
            ▤ Manage announcements <span>→</span>
          </Link>
          <Link to="/staff/inquiries" className="action-row">
            ✉ Manage inquiries <span>→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
