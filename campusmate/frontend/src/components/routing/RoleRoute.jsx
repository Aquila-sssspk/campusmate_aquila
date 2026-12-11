import { Navigate, Outlet } from "react-router-dom";

import { homePathFor, isPublisher, ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";

/**
 * Send users to their own portal if they open a page meant for another role.
 * This is only for user experience: the API enforces every permission.
 * role="publisher" allows staff and admins; role="admin" allows admins only.
 */
export default function RoleRoute({ role }) {
  const { user } = useAuth();
  const allowed =
    role === "publisher" ? isPublisher(user) : role === "admin" ? user?.role === ROLES.ADMIN : user?.role === ROLES.STUDENT;
  if (!allowed) return <Navigate to={homePathFor(user)} replace />;
  return <Outlet />;
}
