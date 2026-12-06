import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { authApi } from "../api/auth";
import { LOGOUT_EVENT, tokenStorage } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  // Restore the session on first load if a token is stored.
  useEffect(() => {
    let active = true;
    if (!tokenStorage.access && !tokenStorage.refresh) {
      setInitializing(false);
      return undefined;
    }
    authApi
      .me()
      .then((profile) => active && setUser(profile))
      .catch(() => tokenStorage.clear())
      .finally(() => active && setInitializing(false));
    return () => {
      active = false;
    };
  }, []);

  // The API client fires this event when the refresh token is no longer valid.
  useEffect(() => {
    const handleForcedLogout = () => setUser(null);
    window.addEventListener(LOGOUT_EVENT, handleForcedLogout);
    return () => window.removeEventListener(LOGOUT_EVENT, handleForcedLogout);
  }, []);

  const login = useCallback(async (email, password, remember = false) => {
    const { access, refresh, user: profile } = await authApi.login(email, password);
    tokenStorage.save({ access, refresh }, remember);
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    const refresh = tokenStorage.refresh;
    try {
      if (refresh) await authApi.logout(refresh);
    } catch {
      // Ignore network errors on logout; local session is cleared regardless.
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const profile = await authApi.updateMe(payload);
    setUser(profile);
    return profile;
  }, []);

  const value = useMemo(
    () => ({ user, initializing, login, logout, updateProfile }),
    [user, initializing, login, logout, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
