import { NavLink } from "react-router-dom";

import { isPublisher, ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useUnread } from "../../context/UnreadContext";
import BellIcon from "../ui/BellIcon";

const STUDENT = [
  { to: "/feed", icon: "▤", label: "Feed" },
  { to: "/saved", icon: "★", label: "Saved" },
  { to: "/notifications", icon: <BellIcon />, label: "Alerts", unread: true },
  { to: "/notices", icon: "✉", label: "Notices" },
  { to: "/faq", icon: "?", label: "FAQ" },
];
const STAFF = [
  { to: "/staff", icon: "⌂", label: "Dashboard", end: true },
  { to: "/staff/announcements/new", icon: "＋", label: "Create" },
  { to: "/staff/notices", icon: "✉", label: "Notices" },
  { to: "/profile", icon: "♙", label: "Profile" },
];

/** Thumb-friendly tab bar shown on phones only (see kbu.css). */
export default function BottomNav() {
  const { user } = useAuth();
  const { unread } = useUnread();
  const links = !isPublisher(user)
    ? STUDENT
    : user.role === ROLES.ADMIN
      ? [...STAFF.slice(0, 2), { to: "/staff/moderation", icon: "⚑", label: "Reports" }, ...STAFF.slice(2)]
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
