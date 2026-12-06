import { Link } from "react-router-dom";

import { formatDate } from "../../utils/format";
import StatusBadge from "./StatusBadge";

/** One clickable inquiry line used in student and staff lists. */
export default function InquiryRow({ inquiry, to, showStudent = false }) {
  return (
    <Link to={to} className="inquiry-item">
      <div className="inquiry-left">
        <h3>{inquiry.subject}</h3>
        <p>
          {showStudent ? `${inquiry.student_name} · ` : ""}
          {inquiry.reference} · {formatDate(inquiry.created_at)}
        </p>
      </div>
      <StatusBadge status={inquiry.status} label={inquiry.status_display} />
    </Link>
  );
}
