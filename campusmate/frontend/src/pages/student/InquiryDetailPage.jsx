import { Link, useParams } from "react-router-dom";

import { inquiriesApi } from "../../api/inquiries";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import Spinner from "../../components/ui/Spinner";
import StatusBadge from "../../components/ui/StatusBadge";
import { useAsync } from "../../hooks/useAsync";
import { formatDate } from "../../utils/format";

export default function InquiryDetailPage() {
  const { id } = useParams();
  const { data: item, loading, error, reload } = useAsync(() => inquiriesApi.get(id), [id]);

  return (
    <section>
      <Link to="/inquiries" className="back-btn">
        ← Back to my inquiries
      </Link>

      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {item && (
        <div className="ticket-detail">
          <div className="panel">
            <span className="eyebrow">INQUIRY {item.reference}</span>
            <h2>{item.subject}</h2>
            <StatusBadge status={item.status} label={item.status_display} />
            <p className="muted">Submitted {formatDate(item.created_at)}</p>
            <div className="ticket-message">{item.message}</div>
            <p className="muted">
              Related announcement:{" "}
              {item.announcement ? (
                <Link to={`/announcements/${item.announcement}`}>{item.announcement_title}</Link>
              ) : (
                "General inquiry"
              )}
            </p>
          </div>

          <div className="panel">
            <h2>Staff response</h2>
            {item.response ? (
              <>
                <div className="ticket-message">{item.response}</div>
                {item.responded_by_name && (
                  <p className="response-meta">
                    Answered by {item.responded_by_name}
                    {item.responded_at ? ` on ${formatDate(item.responded_at)}` : ""}
                  </p>
                )}
              </>
            ) : (
              <EmptyState>Your inquiry is being reviewed. A staff response will appear here.</EmptyState>
            )}

            <h3 className="progress-heading">Inquiry progress</h3>
            <div className="status-summary">
              <div>
                <span className="status-dot resolved" /> Submitted <strong>✓</strong>
              </div>
              <div>
                <span className="status-dot pending" /> Under review{" "}
                <strong>{item.status === "open" ? "—" : "✓"}</strong>
              </div>
              <div>
                <span className="status-dot resolved" /> Answered{" "}
                <strong>{item.status === "resolved" ? "✓" : "—"}</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
