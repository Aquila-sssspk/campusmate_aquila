import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { getErrorMessage } from "../../api/client";
import { homePathFor } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

// Demo-only shortcuts for the hackathon prototype. The server still checks each password and role.
const DEMO_LOGINS = [
  { label: "Student", email: "student@kbuconnect.test", password: "Student@1234" },
  { label: "Staff", email: "staff@kbuconnect.test", password: "Staff@1234" },
  { label: "Admin", email: "admin@kbuconnect.test", password: "Admin@1234" },
  { label: "International Office", email: "intl.office@kbuconnect.test", password: "Staff@1234" },
  { label: "International Department", email: "intl.dept@kbuconnect.test", password: "Staff@1234" },
];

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

  const handleSubmit = (e) => {
    e.preventDefault();
    signIn(form.email.trim(), form.password);
  };

  const signIn = async (email, password) => {
    setError("");
    setSubmitting(true);
    try {
      const profile = await login(email, password, form.remember);
      showToast(`Welcome back, ${profile.display_name.split(" ")[0]}!`);
      const home = homePathFor(profile);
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
        <div className="brand-logo" aria-hidden="true">K</div>
        <h1>KBU Connect</h1>
        <p>University announcements, personalised.</p>
        <div className="login-decoration">
          <span>✦</span>
          <h2>
            Never miss a
            <br />
            deadline again.
          </h2>
          <p>Hackathon prototype · not an official KBU service</p>
        </div>
      </div>

      <div className="login-form-area">
        <form className="login-card" onSubmit={handleSubmit} noValidate>
          <span className="eyebrow">WELCOME TO KBU CONNECT</span>
          <h2>Welcome back!</h2>
          <p className="muted">Sign in to see announcements for you.</p>

          {error && <div className="form-error" role="alert">{error}</div>}

          <label htmlFor="email">University email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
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
            New student? <Link to="/signup">Create an account</Link>
          </p>
          <div className="demo-accounts">
            <strong>Quick demo login</strong>
            <p className="muted small-note">Sample accounts for judging the prototype. Not real people or offices.</p>
            <div className="demo-login-grid">
              {DEMO_LOGINS.map((d) => (
                <button key={d.email} type="button" className="btn btn-outline btn-sm" disabled={submitting}
                  onClick={() => signIn(d.email, d.password)} title={d.email}>
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
