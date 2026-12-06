import api from "./client";
import { cleanParams } from "./announcements";

export const inquiriesApi = {
  list: (params) => api.get("/inquiries/", { params: cleanParams(params) }).then((r) => r.data),
  get: (id) => api.get(`/inquiries/${id}/`).then((r) => r.data),
  create: (payload) => api.post("/inquiries/", payload).then((r) => r.data),
  respond: (id, payload) => api.post(`/inquiries/${id}/respond/`, payload).then((r) => r.data),
  stats: () => api.get("/inquiries/stats/").then((r) => r.data),
};
