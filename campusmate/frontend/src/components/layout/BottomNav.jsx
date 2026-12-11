import { Bell, Bookmark, CircleHelp, Flag, LayoutDashboard, Mail, Newspaper, SquarePen, UserRound } from "lucide-react";
import { NavLink } from "react-router-dom";

import { isPublisher, ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useUnread } from "../../context/UnreadContext";

const STUDENT = [
  { to: "/feed", icon: <Newspaper size={18} />, label: "Feed" },
  { to: "/saved", icon: <Bookmark size={18} />, label: "Saved" },
  { to: "/notifications", icon: <Bell size={18} />, label: "Alerts", unread: true },
  { to: "/notices", icon: <Mail size={18} />, label: "Notices" },
  { to: "/faq", icon: <CircleHelp size={18} />, label: "FAQ" },
];
const STAFF = [
  { to: "/staff", icon: <LayoutDashboard size={18} />, label: "Dashboard", end: true },
  { to: "/staff/announcements/new", icon: <SquarePen size={18} />, label: "Create" },
  { to: "/staff/notices", icon: <Mail size={18} />, label: "Notices" },
  { to: "/profile", icon: <UserRound size={18} />, label: "Profile" },
];

/** Thumb-friendly tab bar shown on phones only (see kbu.css). */
export default function BottomNav() {
  const { user } = useAuth();
  const { unread } = useUnread();
  const links = !isPublisher(user)
    ? STUDENT
    : user.role === ROLES.ADMIN
      ? [...STAFF.slice(0, 2), { to: "/staff/moderation", icon: <Flag size={18} />, label: "Reports" }, ...STAFF.slice(2)]
      : STAFF;
  return (
    <nav className="bottom-nav" aria-label="Primary">
      {links.map((l) => (
        <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `bottom-link${isActive ? " active" : ""}`}>
          <span aria-hidden="true" className="bottom-icon">
            {l.icon}
            {l.unread && unread > 0 && <span className="bell-dot">{unread}</span>}
          </span>
          <span>{l.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
