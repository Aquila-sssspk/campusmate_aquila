import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";

import { notificationsApi } from "../api/notifications";
import { useAuth } from "./AuthContext";

const UnreadContext = createContext({ unread: 0, refresh: () => {} });

export function UnreadProvider({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(() => {
    if (!user) return;
    notificationsApi
      .unreadCount()
      .then(setUnread)
      .catch(() => {});
  }, [user]);

  // Refresh on navigation and every 30 seconds.
  useEffect(() => {
    refresh();
  }, [refresh, location.pathname]);
  useEffect(() => {
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, [refresh]);

  const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);
  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

export const useUnread = () => useContext(UnreadContext);
