import api from "./client";

/** Drop empty/"all" filters so they are not sent as query params. */
export function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== "" && v !== null && v !== undefined && v !== "all")
  );
}

export const announcementsApi = {
  list: (params) => api.get("/announcements/", { params: cleanParams(params) }).then((r) => r.data),
  get: (id) => api.get(`/announcements/${id}/`).then((r) => r.data),
  create: (payload) => api.post("/announcements/", payload).then((r) => r.data),
  update: (id, payload) => api.put(`/announcements/${id}/`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/announcements/${id}/`),
  stats: () => api.get("/announcements/stats/").then((r) => r.data),
};
