import { NavLink, useNavigate } from "react-router-dom";

import { isPublisher, ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useUnread } from "../../context/UnreadContext";
import { initials } from "../../utils/format";
import BellIcon from "../ui/BellIcon";

const STUDENT_LINKS = [
  { to: "/feed", icon: "▤", label: "Feed" },
  { to: "/saved", icon: "★", label: "Saved" },
  { to: "/notifications", icon: <BellIcon />, label: "Notifications", unread: true },
  { to: "/notices", icon: "✉", label: "Private notices" },
  { to: "/faq", icon: "?", label: "FAQ assistant" },
  { to: "/profile", icon: "♙", label: "Profile" },
];

const STAFF_LINKS = [
  { to: "/staff", icon: "⌂", label: "Dashboard", end: true },
  { to: "/staff/announcements/new", icon: "＋", label: "Create announcement" },
  { to: "/staff/notices", icon: "✉", label: "Private notices" },
  { to: "/faq", icon: "?", label: "FAQ" },
  { to: "/profile", icon: "♙", label: "Profile" },
];

const navClass = ({ isActive }) => `nav-item${isActive ? " active" : ""}`;

export default function Sidebar({ open }) {
  const { user, logout } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();
  const { unread } = useUnread();

  const links = !isPublisher(user)
    ? STUDENT_LINKS
    : user.role === ROLES.ADMIN
      ? [...STAFF_LINKS.slice(0, 2), { to: "/staff/moderation", icon: "⚑", label: "Moderation" }, ...STAFF_LINKS.slice(2)]
      : STAFF_LINKS;

  const handleLogout = async () => {
    await logout();
    showToast("You have logged out.");
    navigate("/login", { replace: true });
  };

  return (
    <aside className={`sidebar${open ? " mobile-open" : ""}`} aria-label="Main navigation">
      <div className="sidebar-brand">
        <div className="brand-logo" aria-hidden="true">K</div>
        <div>
          <h2>KBU Connect</h2>
          <span>Student prototype</span>
        </div>
      </div>

      <div className="sidebar-section">
        <nav>
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={navClass}>
              <span aria-hidden="true">{link.icon}</span> {link.label}
              {link.unread && unread > 0 && (
                <span className="nav-count" aria-label={`${unread} unread`}>
                  {unread}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="sidebar-bottom">
        <button type="button" className="nav-item" onClick={handleLogout}>
          <span aria-hidden="true">↪</span> Log out
        </button>
        <div className="sidebar-user">
          <div className="avatar" aria-hidden="true">{initials(user.display_name)}</div>
          <div>
            <strong>{user.display_name}</strong>
            <small>{user.role_display}{user.role === ROLES.ADMIN ? " (all announcements)" : ""}</small>
          </div>
        </div>
      </div>
    </aside>
  );
}
