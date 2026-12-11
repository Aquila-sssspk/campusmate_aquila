import api from "./client";

export const notificationsApi = {
  list: (params) => api.get("/notifications/", { params }).then((r) => r.data),
  unreadCount: () => api.get("/notifications/unread-count/").then((r) => r.data.unread),
  markRead: (id) => api.post(`/notifications/${id}/read/`),
  markAllRead: () => api.post("/notifications/read-all/"),
  outbox: (params) => api.get("/outbox/", { params }).then((r) => r.data),
};

let metaPromise = null;
/** Faculties/departments (sample data), categories. Cached for the session. */
export function loadMeta() {
  if (!metaPromise) {
    metaPromise = api.get("/meta/").then((r) => r.data).catch((err) => {
      metaPromise = null;
      throw err;
    });
  }
  return metaPromise;
}
