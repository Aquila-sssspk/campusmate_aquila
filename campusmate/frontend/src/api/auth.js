import api from "./client";

export const authApi = {
  login: (email, password) => api.post("/auth/login/", { email, password }).then((r) => r.data),
  logout: (refresh) => api.post("/auth/logout/", { refresh }),
  me: () => api.get("/auth/me/").then((r) => r.data),
  updateMe: (payload) => api.patch("/auth/me/", payload).then((r) => r.data),
  signupState: () => api.get("/auth/microsoft/setup/").then((r) => r.data),
  finishSignup: (payload, csrfToken) =>
    api.post("/auth/microsoft/setup/", payload, {
      headers: { "X-CSRFToken": csrfToken },
    }).then((r) => r.data),
};
