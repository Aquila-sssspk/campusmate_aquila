import { Navigate, Outlet } from "react-router-dom";

import { ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";

/** Send users to their own portal if they open a page meant for another role. */
export default function RoleRoute({ role }) {
  const { user } = useAuth();
  if (user?.role !== role) {
    return <Navigate to={user?.role === ROLES.STAFF ? "/staff" : "/dashboard"} replace />;
  }
  return <Outlet />;
}
