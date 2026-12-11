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
  update: (id, payload) => api.patch(`/announcements/${id}/`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/announcements/${id}/`),
  publish: (id) => api.post(`/announcements/${id}/publish/`).then((r) => r.data),
  archive: (id) => api.post(`/announcements/${id}/archive/`).then((r) => r.data),
  cancel: (id) => api.post(`/announcements/${id}/cancel/`).then((r) => r.data),
  save: (id) => api.post(`/announcements/${id}/save/`).then((r) => r.data),
  unsave: (id) => api.delete(`/announcements/${id}/save/`).then((r) => r.data),
  click: (id) => api.post(`/announcements/${id}/click/`).then((r) => r.data),
  manage: (params) =>
    api.get("/announcements/manage/", { params: cleanParams(params) }).then((r) => r.data),
  stats: () => api.get("/announcements/stats/").then((r) => r.data),
  uploadPoster: (id, file) => {
    const form = new FormData();
    form.append("file", file);
    return api
      .post(`/announcements/${id}/poster/`, form, { headers: { "Content-Type": "multipart/form-data" } })
      .then((r) => r.data);
  },
  removePoster: (id) => api.delete(`/announcements/${id}/poster/`),
  uploadAfterImage: (id, file) => {
    const form = new FormData();
    form.append("file", file);
    return api
      .post(`/announcements/${id}/after-registration-image/`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },
  removeAfterImage: (id) => api.delete(`/announcements/${id}/after-registration-image/`),
  posterBlob: (path) => api.get(path, { responseType: "blob" }).then((r) => r.data),
  myRegistration: (id) => api.get(`/announcements/${id}/register/`).then((r) => r.data),
  register: (id, answers) => api.post(`/announcements/${id}/register/`, { answers }).then((r) => r.data),
  withdraw: (id) => api.delete(`/announcements/${id}/register/`),
  responses: (id) => api.get(`/announcements/${id}/responses/`).then((r) => r.data),
  responsesCsv: (id) =>
    api.get(`/announcements/${id}/responses/`, { params: { export: "csv" }, responseType: "blob" }).then((r) => r.data),
  report: (id, reason) => api.post(`/announcements/${id}/report/`, { reason }).then((r) => r.data),
  moderation: () => api.get("/announcements/moderation/").then((r) => r.data),
  takeDown: (id, reason) => api.post(`/announcements/${id}/remove/`, { reason }).then((r) => r.data),
  restore: (id) => api.post(`/announcements/${id}/restore/`).then((r) => r.data),
  dismissReports: (id) => api.post(`/announcements/${id}/dismiss-reports/`).then((r) => r.data),
  saved: (params) => api.get("/saved/", { params: cleanParams(params) }).then((r) => r.data),
};
