import api from "./client";

export const campusApi = {
  lookupStudent: (studentId) =>
    api.get("/students/lookup/", { params: { student_id: studentId } }).then((r) => r.data),
  notices: () => api.get("/notices/", { params: { page_size: 100 } }).then((r) => r.data),
  sendNotice: (payload) => api.post("/notices/", payload).then((r) => r.data),
  deleteNotice: (id) => api.delete(`/notices/${id}/`),
  readNotice: (id) => api.post(`/notices/${id}/read/`).then((r) => r.data),
  toggleDone: (id) => api.post(`/notices/${id}/complete/`).then((r) => r.data),
  faqs: (q) => api.get("/faqs/", { params: q ? { q } : {} }).then((r) => r.data),
  createFaq: (payload) => api.post("/faqs/", payload).then((r) => r.data),
  updateFaq: (id, payload) => api.patch(`/faqs/${id}/`, payload).then((r) => r.data),
  deleteFaq: (id) => api.delete(`/faqs/${id}/`),
};
