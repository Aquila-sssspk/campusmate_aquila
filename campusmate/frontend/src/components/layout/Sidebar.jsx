import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";

import { inquiriesApi } from "../../api/inquiries";
import { ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { initials } from "../../utils/format";

const STUDENT_LINKS = [
  { to: "/dashboard", icon: "⌂", label: "Overview" },
  { to: "/announcements", icon: "▤", label: "Announcements" },
  { to: "/inquiries", icon: "✉", label: "My Inquiries", countKey: "total" },
  { to: "/help", icon: "♡", label: "Help Center" },
];

const STAFF_LINKS = [
  { to: "/staff", icon: "⌂", label: "Overview", end: true },
  { to: "/staff/announcements", icon: "▤", label: "Announcements" },
  { to: "/staff/inquiries", icon: "✉", label: "Inquiry Management", countKey: "open" },
];

const navClass = ({ isActive }) => `nav-item${isActive ? " active" : ""}`;

export default function Sidebar({ open }) {
  const { user, logout } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [counts, setCounts] = useState(null);

  const isStaff = user.role === ROLES.STAFF;
  const links = isStaff ? STAFF_LINKS : STUDENT_LINKS;

  // Refresh the badge counts when navigating so they stay current.
  useEffect(() => {
    let active = true;
    inquiriesApi
      .stats()
      .then((data) => active && setCounts(data))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    showToast("You have logged out.");
    navigate("/login", { replace: true });
  };

  return (
    <aside className={`sidebar${open ? " mobile-open" : ""}`}>
      <div className="sidebar-brand">
        <div className="brand-logo">C</div>
        <div>
          <h2>CampusMate</h2>
          <span>Your Campus. One Place.</span>
        </div>
      </div>

      <div className="sidebar-section">
        <p className="sidebar-label">MAIN MENU</p>
        <nav>
          {links.map((link) => {
            const count = link.countKey && counts ? counts[link.countKey] : null;
            return (
              <NavLink key={link.to} to={link.to} end={link.end} className={navClass}>
                <span>{link.icon}</span> {link.label}
                {count > 0 && <span className="nav-count">{count}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-bottom">
        <NavLink to="/profile" className={navClass}>
          <span>♙</span> My Profile
        </NavLink>
        <button type="button" className="nav-item" onClick={handleLogout}>
          <span>↪</span> Log out
        </button>
        <div className="sidebar-user">
          <div className="avatar">{initials(user.display_name)}</div>
          <div>
            <strong>{user.display_name}</strong>
            <small>{user.role_display}</small>
          </div>
        </div>
      </div>
    </aside>
  );
}
