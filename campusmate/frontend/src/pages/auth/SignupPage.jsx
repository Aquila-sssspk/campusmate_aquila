import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";

import { authApi } from "../../api/auth";
import { API_URL, getErrorMessage } from "../../api/client";
import { YEARS } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useMeta } from "../../hooks/useMeta";

const signupMessages = {
  expired: "Your verification expired. Please start again.",
  failed: "Microsoft verification failed. Please try again.",
  ineligible: "This Microsoft account is not approved for student signup.",
  existing: "An account already exists. Sign in or contact support.",
  unavailable: "Microsoft signup is currently unavailable.",
};

export default function SignupPage() {
  const { user, login } = useAuth();
  const { meta } = useMeta();
  const showToast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [setup, setSetup] = useState(null);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    first_name: "", last_name: "", email: "", password: "", faculty: "", department: "", year_of_study: "",
  });
  const [error, setError] = useState(signupMessages[params.get("status")] || "");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    authApi.signupState()
      .then((state) => { if (active) setSetup(state); })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, "Unable to load signup."));
      });
    return () => { active = false; };
  }, []);

  if (user) return <Navigate to="/" replace />;
  const faculty = meta?.faculties.find((f) => f.value === form.faculty);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!setup?.active || submitting) return;
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      if (!setup.email) {
        const result = await authApi.finishSignup({ email: form.email }, setup.csrfToken);
        setNotice(result.detail);
        return;
      }
      const profile = {
        first_name: form.first_name,
        last_name: form.last_name,
        password: form.password,
        faculty: form.faculty,
        department: form.department,
      };
      await authApi.finishSignup({
        ...profile,
        year_of_study: Number(form.year_of_study),
      }, setup.csrfToken);
      try {
        await login(setup.email, form.password);
      } catch {
        showToast("Account created. Sign in with your new password.");
        navigate("/login", { replace: true });
        return;
      }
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
        <form className="login-card" onSubmit={handleSubmit}>
          <span className="eyebrow">STUDENT SIGN-UP</span>
          <h2>Create your account</h2>

          {error && <div className="form-error" role="alert">{error}</div>}
          {notice && <p role="status">{notice}</p>}
          {!setup && !error && <p role="status">Loading signup…</p>}
          {setup && !setup.enabled && <p>Microsoft signup is currently unavailable.</p>}
          {setup?.enabled && !setup.active && (
            <a className="btn btn-primary full-width" href={`${API_URL}/auth/microsoft/start/`}>
              Verify with KBU Microsoft
            </a>
          )}
          {setup?.active && !setup.email && (
            <>
              <label htmlFor="verify-email">University email</label>
              <input id="verify-email" type="email" autoComplete="email" value={form.email}
                onChange={(e) => set("email", e.target.value)} required />
              <button type="submit" className="btn btn-primary full-width" disabled={submitting}>
                {submitting ? "Sending…" : "Send verification link"}
              </button>
            </>
          )}
          {setup?.email && (
            <>
              <label htmlFor="first_name">First name</label>
              <input id="first_name" autoComplete="given-name" value={form.first_name} onChange={(e) => set("first_name", e.target.value)} required />
              <label htmlFor="last_name">Last name</label>
              <input id="last_name" autoComplete="family-name" value={form.last_name} onChange={(e) => set("last_name", e.target.value)} required />
              <label htmlFor="email">Verified university email</label>
              <input id="email" type="email" value={setup.email} readOnly />
              <label htmlFor="password">KBU Connect password</label>
              <input id="password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set("password", e.target.value)} required aria-describedby="pw-help" />
              <small id="pw-help" className="muted">At least 8 characters, not too common.</small>
              <label htmlFor="faculty">Faculty (sample)</label>
              <select id="faculty" required value={form.faculty} onChange={(e) => setForm((f) => ({ ...f, faculty: e.target.value, department: "" }))}>
                <option value="">Select faculty</option>
                {meta?.faculties.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
              <label htmlFor="department">Department (sample)</label>
              <select id="department" required value={form.department} disabled={!faculty} onChange={(e) => set("department", e.target.value)}>
                <option value="">{faculty ? "Select department" : "Select a faculty first"}</option>
                {faculty?.departments.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
              <label htmlFor="year">Year of study</label>
              <select id="year" required value={form.year_of_study} onChange={(e) => set("year_of_study", e.target.value)}>
                <option value="">Select year</option>
                {YEARS.map((y) => <option key={y} value={y}>Year {y}</option>)}
              </select>
              <button type="submit" className="btn btn-primary full-width" disabled={submitting}>
                {submitting ? "Creating account…" : "Create student account"}
              </button>
            </>
          )}
          <p className="demo-hint">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </form>
      </div>
    </section>
  );
}
