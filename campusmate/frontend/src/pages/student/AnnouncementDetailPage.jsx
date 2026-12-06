import { Link, useNavigate, useParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import ErrorState from "../../components/ui/ErrorState";
import Spinner from "../../components/ui/Spinner";
import { useAsync } from "../../hooks/useAsync";
import { formatDate } from "../../utils/format";

export default function AnnouncementDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: item, loading, error, reload } = useAsync(() => announcementsApi.get(id), [id]);

  return (
    <section>
      <Link to="/announcements" className="back-btn">
        ← Back to announcements
      </Link>

      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {item && (
        <article className="panel detail-article">
          <span className="category-badge">{item.category_display}</span>
          <h1>{item.title}</h1>
          <div className="detail-meta">
            {item.department} · {formatDate(item.publish_date)} · {item.audience_display}
          </div>
          <div className="article-body">{item.content}</div>
          <div className="article-footer">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/inquiries/new?announcement=${item.id}`)}
            >
              Ask a Question →
            </button>
          </div>
        </article>
      )}
    </section>
  );
}
