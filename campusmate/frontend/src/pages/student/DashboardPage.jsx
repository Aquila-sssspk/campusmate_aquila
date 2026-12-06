import { Link } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { inquiriesApi } from "../../api/inquiries";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDate, greeting } from "../../utils/format";

const QUICK_LINKS = [
  { to: "/announcements", icon: "▤", color: "blue", title: "Announcements", text: "Find university updates" },
  { to: "/inquiries/new", icon: "✉", color: "gold", title: "Ask a question", text: "Get help from staff" },
  { to: "/inquiries", icon: "✓", color: "green", title: "My inquiries", text: "Track your questions" },
  { to: "/help", icon: "♡", color: "purple", title: "Help center", text: "Find support" },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const latest = useAsync(() => announcementsApi.list({ page_size: 3 }), []);
  const stats = useAsync(() => inquiriesApi.stats(), []);
  const firstName = user.first_name || user.display_name.split(" ")[0];

  return (
    <section>
      <PageHeading
        eyebrow="STUDENT PORTAL"
        title={`${greeting()}, ${firstName} 👋`}
        description="Here's what's happening around your campus today."
        action={
          <Link to="/announcements" className="btn btn-primary">
            Explore announcements →
          </Link>
        }
      />

      <div className="hero-card">
        <div className="hero-content">
          <span className="hero-tag">✦ CAMPUS HIGHLIGHTS</span>
          <h2>
            Stay connected
            <br />
            with your campus.
          </h2>
          <p>Discover the latest updates, important notices, and university information in one place.</p>
          <Link to="/announcements" className="btn btn-light">
            Explore updates →
          </Link>
        </div>
        <div className="hero-symbol">✦</div>
      </div>

      <div className="section-heading">
        <div>
          <h2>Quick access</h2>
          <p>Everything you need, just one click away.</p>
        </div>
      </div>

      <div className="quick-grid">
        {QUICK_LINKS.map((item) => (
          <Link key={item.title} to={item.to} className="quick-card">
            <span className={`quick-icon ${item.color}`}>{item.icon}</span>
            <strong>{item.title}</strong>
            <small>{item.text}</small>
            <span className="card-arrow">↗</span>
          </Link>
        ))}
      </div>

      <div className="content-grid">
        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Latest announcements</h2>
              <p>Important updates from your university.</p>
            </div>
            <Link to="/announcements" className="text-btn">
              View all →
            </Link>
          </div>

          {latest.loading && <Spinner />}
          {latest.error && <ErrorState error={latest.error} onRetry={latest.reload} />}
          {latest.data && (
            <div className="announcement-list">
              {latest.data.results.length === 0 ? (
                <EmptyState>No announcements available.</EmptyState>
              ) : (
                latest.data.results.map((item) => (
                  <div key={item.id} className="announcement-row">
                    <div className="announcement-icon">▤</div>
                    <div>
                      <h3>{item.title}</h3>
                      <p>
                        {item.department} · {formatDate(item.publish_date)}
                      </p>
                      <Link to={`/announcements/${item.id}`} className="text-btn">
                        Read details →
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="panel inquiry-summary">
          <div className="section-heading">
            <div>
              <h2>My inquiries</h2>
              <p>Keep track of your questions.</p>
            </div>
          </div>
          <div className="summary-number">{stats.data?.total ?? "–"}</div>
          <p className="muted">Total submitted inquiries</p>
          <div className="status-summary">
            <div>
              <span className="status-dot open" /> Open <strong>{stats.data?.open ?? "–"}</strong>
            </div>
            <div>
              <span className="status-dot pending" /> Pending <strong>{stats.data?.pending ?? "–"}</strong>
            </div>
            <div>
              <span className="status-dot resolved" /> Resolved{" "}
              <strong>{stats.data?.resolved ?? "–"}</strong>
            </div>
          </div>
          <Link to="/inquiries" className="btn btn-outline full-width">
            View my inquiries →
          </Link>
        </div>
      </div>
    </section>
  );
}
