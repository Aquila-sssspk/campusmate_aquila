import { Link } from "react-router-dom";

import { formatDate } from "../../utils/format";
import PosterImage from "./PosterImage";
import RelevanceBadge from "./RelevanceBadge";
import SeatsBadge from "./SeatsBadge";
import RegistrationBadge, { DeadlineLine, DemoBadge } from "./RegistrationBadge";

export default function AnnouncementCard({ item, showEligibility = false }) {
  const cancelled = item.status === "cancelled";
  return (
    <article className={`announcement-card kbu-card card-rel-${item.relevance}${cancelled ? " is-cancelled" : ""}`}>
      {item.poster_url && <PosterImage path={item.poster_url} alt="" className="card-poster" />}
      <div className="card-badges">
        {item.pinned && <span className="pin-badge">📌 Pinned</span>}
        <RelevanceBadge item={item} />
        <span className={`category-badge cat-${item.category}`}>{item.category_display}</span>
        <RegistrationBadge state={item.registration_state} />
        <SeatsBadge item={item} />
        {item.is_registered && <span className="registered-badge">✓ Registered</span>}
        {item.is_saved && !item.is_registered && <span className="saved-badge">★ Saved</span>}
        <DemoBadge show={item.is_demo} />
      </div>
      <h3>
        <Link to={`/announcements/${item.id}`} className="card-title-link">
          {item.title}
        </Link>
      </h3>
      <p>{item.excerpt}</p>
      <DeadlineLine announcement={item} />
      <dl className="card-facts">
        <div>
          <dt>Publisher</dt>
          <dd>{item.publisher}</dd>
        </div>
        <div>
          <dt>Audience</dt>
          <dd>{item.audience_summary}</dd>
        </div>
        <div>
          <dt>Published</dt>
          <dd>{formatDate(item.published_at)}</dd>
        </div>
      </dl>
      {showEligibility && item.eligible === false && (
        <p className="eligibility-note">Not targeted at your profile. You can still read and save it.</p>
      )}
      {showEligibility && item.eligible === true && !item.audience_all && (
        <p className="eligibility-note ok">✓ Matches your profile</p>
      )}
    </article>
  );
}
