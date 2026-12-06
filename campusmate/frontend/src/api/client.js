import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL || "/api";

const ACCESS_KEY = "campusmate.access";
const REFRESH_KEY = "campusmate.refresh";
export const LOGOUT_EVENT = "campusmate:logout";

/**
 * Tokens live in localStorage when "Remember me" is ticked,
 * otherwise in sessionStorage (cleared when the browser closes).
 */
export const tokenStorage = {
  get access() {
    return localStorage.getItem(ACCESS_KEY) || sessionStorage.getItem(ACCESS_KEY);
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY) || sessionStorage.getItem(REFRESH_KEY);
  },
  get store() {
    return localStorage.getItem(REFRESH_KEY) ? localStorage : sessionStorage;
  },
  save({ access, refresh }, remember) {
    const store = remember === undefined ? this.store : remember ? localStorage : sessionStorage;
    if (access) store.setItem(ACCESS_KEY, access);
    if (refresh) store.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    [localStorage, sessionStorage].forEach((store) => {
      store.removeItem(ACCESS_KEY);
      store.removeItem(REFRESH_KEY);
    });
  },
};

const api = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = tokenStorage.access;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Refresh an expired access token once, sharing a single in-flight refresh request.
let refreshPromise = null;

function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_URL}/auth/refresh/`, { refresh: tokenStorage.refresh })
      .then(({ data }) => {
        tokenStorage.save(data);
        return data.access;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const isAuthCall = /\/auth\/(login|refresh)\//.test(original?.url || "");

    if (error.response?.status === 401 && !original._retry && !isAuthCall && tokenStorage.refresh) {
      original._retry = true;
      try {
        const access = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${access}`;
        return api(original);
      } catch {
        tokenStorage.clear();
        window.dispatchEvent(new Event(LOGOUT_EVENT));
      }
    }
    return Promise.reject(error);
  }
);

/** Turn a DRF error response into a single readable message. */
export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  const data = error?.response?.data;
  if (!error?.response) return "Cannot reach the server. Check your connection.";
  if (!data) return fallback;
  if (typeof data === "string") return fallback;
  if (data.detail) return data.detail;

  const firstKey = Object.keys(data)[0];
  const value = data[firstKey];
  const message = Array.isArray(value) ? value[0] : value;
  if (typeof message !== "string") return fallback;
  return firstKey === "non_field_errors" ? message : `${humanize(firstKey)}: ${message}`;
}

function humanize(key) {
  return key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export default api;
