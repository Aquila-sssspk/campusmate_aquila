import { Bell, Bookmark, CircleHelp, Flag, LayoutDashboard, LogOut, Mail, Newspaper, SquarePen, UserRound } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";

import { isPublisher, ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useUnread } from "../../context/UnreadContext";
import { initials } from "../../utils/format";

const STUDENT_LINKS = [
  { to: "/feed", icon: <Newspaper size={18} />, label: "Feed" },
  { to: "/saved", icon: <Bookmark size={18} />, label: "Saved" },
  { to: "/notifications", icon: <Bell size={18} />, label: "Notifications", unread: true },
  { to: "/notices", icon: <Mail size={18} />, label: "Private notices" },
  { to: "/faq", icon: <CircleHelp size={18} />, label: "FAQ assistant" },
  { to: "/profile", icon: <UserRound size={18} />, label: "Profile" },
];

const STAFF_LINKS = [
  { to: "/staff", icon: <LayoutDashboard size={18} />, label: "Dashboard", end: true },
  { to: "/staff/announcements/new", icon: <SquarePen size={18} />, label: "Create announcement" },
  { to: "/staff/notices", icon: <Mail size={18} />, label: "Private notices" },
  { to: "/faq", icon: <CircleHelp size={18} />, label: "FAQ" },
  { to: "/profile", icon: <UserRound size={18} />, label: "Profile" },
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
      ? [...STAFF_LINKS.slice(0, 2), { to: "/staff/moderation", icon: <Flag size={18} />, label: "Moderation" }, ...STAFF_LINKS.slice(2)]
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
          <span aria-hidden="true"><LogOut size={18} /></span> Log out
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
