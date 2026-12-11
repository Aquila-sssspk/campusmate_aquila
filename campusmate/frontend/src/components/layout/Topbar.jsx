import { Link } from "react-router-dom";

import { isPublisher } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useUnread } from "../../context/UnreadContext";
import { formatLongToday, initials } from "../../utils/format";
import { Bell } from "lucide-react";

export default function Topbar() {
  const { user } = useAuth();
  const { unread } = useUnread();

  return (
    <header className="topbar">
      <div>
        <span className="topbar-date">{formatLongToday()} · Bangkok time</span>
      </div>
      <div className="topbar-right">
        {!isPublisher(user) && (
          <Link
            to="/notifications"
            className="icon-btn notification-btn"
            aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
          >
            <Bell size={20} aria-hidden="true" />{unread > 0 && <span className="bell-dot">{unread}</span>}
          </Link>
        )}
        <Link to="/profile" className="top-user">
          <div className="avatar" aria-hidden="true">{initials(user.display_name)}</div>
          <div>
            <strong>{user.display_name}</strong>
            <small>{user.role_display}</small>
          </div>
        </Link>
      </div>
    </header>
  );
}
