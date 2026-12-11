import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { authApi } from "../../api/auth";
import { getErrorMessage } from "../../api/client";
import { YEARS } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useMeta } from "../../hooks/useMeta";

/** Public sign-up creates STUDENT accounts only. Staff and admins are created by an admin. */
export default function SignupPage() {
  const { user, login } = useAuth();
  const { meta } = useMeta();
  const showToast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    first_name: "", last_name: "", email: "", password: "", faculty: "", department: "", year_of_study: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/" replace />;
  const faculty = meta?.faculties.find((f) => f.value === form.faculty);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await authApi.register({
        ...form,
        email: form.email.trim(),
        year_of_study: form.year_of_study ? Number(form.year_of_study) : null,
      });
      await login(form.email.trim(), form.password, true);
      showToast("Welcome to KBU Connect!", "success");
      navigate("/feed", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Could not create your account."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="login-screen">
      <div className="login-brand">
        <div className="brand-logo" aria-hidden="true">K</div>
        <h1>KBU Connect</h1>
        <p>Never miss a deadline.</p>
      </div>
      <div className="login-form-area">
        <form className="login-card" onSubmit={handleSubmit} noValidate>
          <span className="eyebrow">STUDENT SIGN-UP</span>
          <h2>Create your account</h2>
          <p className="muted">Staff accounts are created by an administrator.</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label htmlFor="first_name">First name</label>
          <input id="first_name" autoComplete="given-name" value={form.first_name} onChange={(e) => set("first_name", e.target.value)} required />
          <label htmlFor="last_name">Last name</label>
          <input id="last_name" autoComplete="family-name" value={form.last_name} onChange={(e) => set("last_name", e.target.value)} required />
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} required />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set("password", e.target.value)} required aria-describedby="pw-help" />
          <small id="pw-help" className="muted">At least 8 characters, not too common.</small>
          <label htmlFor="faculty">Faculty (sample)</label>
          <select id="faculty" value={form.faculty} onChange={(e) => setForm((f) => ({ ...f, faculty: e.target.value, department: "" }))}>
            <option value="">Select later</option>
            {meta?.faculties.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          <label htmlFor="department">Department (sample)</label>
          <select id="department" value={form.department} disabled={!faculty} onChange={(e) => set("department", e.target.value)}>
            <option value="">{faculty ? "Select department" : "Select a faculty first"}</option>
            {faculty?.departments.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
          <label htmlFor="year">Year of study</label>
          <select id="year" value={form.year_of_study} onChange={(e) => set("year_of_study", e.target.value)}>
            <option value="">Select later</option>
            {YEARS.map((y) => <option key={y} value={y}>Year {y}</option>)}
          </select>
          <button type="submit" className="btn btn-primary full-width" disabled={submitting || !form.email || !form.password}>
            {submitting ? "Creating account…" : "Create student account"}
          </button>
          <p className="demo-hint">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </form>
      </div>
    </section>
  );
}
