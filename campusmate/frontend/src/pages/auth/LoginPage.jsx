import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";

import { getErrorMessage } from "../../api/client";
import { ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

export default function LoginPage() {
  const { user, login } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: "", password: "", remember: true });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const profile = await login(form.email.trim(), form.password, form.remember);
      showToast(`Welcome back, ${profile.display_name.split(" ")[0]}!`);
      const home = profile.role === ROLES.STAFF ? "/staff" : "/dashboard";
      navigate(location.state?.from?.pathname || home, { replace: true });
    } catch (err) {
      setError(
        err.response?.status === 401
          ? "Incorrect email or password."
          : getErrorMessage(err, "Unable to sign in right now.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="login-screen">
      <div className="login-brand">
        <div className="brand-logo">C</div>
        <h1>CampusMate</h1>
        <p>Your Campus. One Place.</p>
        <div className="login-decoration">
          <span>✦</span>
          <h2>
            Your university
            <br />
            life, simplified.
          </h2>
          <p>Stay informed. Ask questions. Get answers.</p>
        </div>
      </div>

      <div className="login-form-area">
        <form className="login-card" onSubmit={handleSubmit} noValidate>
          <span className="eyebrow">WELCOME TO CAMPUSMATE</span>
          <h2>Welcome back!</h2>
          <p className="muted">Sign in to access your university portal.</p>

          {error && <div className="form-error" role="alert">{error}</div>}

          <label htmlFor="email">University email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="student@university.ac.th"
            value={form.email}
            onChange={handleChange}
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={form.password}
            onChange={handleChange}
            required
          />

          <div className="login-options">
            <label className="remember">
              <input
                type="checkbox"
                name="remember"
                checked={form.remember}
                onChange={handleChange}
              />{" "}
              Remember me
            </label>
            <a
              href="#forgot"
              onClick={(e) => {
                e.preventDefault();
                showToast("Please contact university IT support to reset your password.");
              }}
            >
              Forgot password?
            </a>
          </div>

          <button
            type="submit"
            className="btn btn-primary full-width"
            disabled={submitting || !form.email || !form.password}
          >
            {submitting ? "Signing in…" : "Sign In →"}
          </button>
          <p className="demo-hint">
            Demo: student@university.ac.th / Student@1234 · admin@university.ac.th / Admin@1234
          </p>
        </form>
      </div>
    </section>
  );
}
