import { Link } from "react-router-dom";

import { ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { formatLongToday, initials } from "../../utils/format";

export default function Topbar() {
  const { user } = useAuth();
  const inquiriesPath = user.role === ROLES.STAFF ? "/staff/inquiries" : "/inquiries";

  return (
    <header className="topbar">
      <div>
        <span className="topbar-date">{formatLongToday()}</span>
      </div>
      <div className="topbar-right">
        <Link to={inquiriesPath} className="icon-btn notification-btn" title="Inquiries">
          ♧
        </Link>
        <Link to="/profile" className="top-user">
          <div className="avatar">{initials(user.display_name)}</div>
          <div>
            <strong>{user.display_name}</strong>
            <small>{user.role === ROLES.STAFF ? "Staff" : "Student"}</small>
          </div>
        </Link>
      </div>
    </header>
  );
}
