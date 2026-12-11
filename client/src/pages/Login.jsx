import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthPage from "../components/AuthPage";
import { useAuth } from "../context/useAuth";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(form);
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPage>
      <div className="auth-form-wrap">
        <span className="eyebrow">Welcome back</span>
        <h2>Your shelf is waiting.</h2>
        <p className="auth-subtitle">Sign in to continue your reading journey.</p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="email">Email address</label>
            <input id="email" type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </div>
          <div className="form-field">
            <label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
          </div>
          <button className="button button-primary auth-submit" disabled={busy}>{busy ? "Signing in…" : "Sign in to your shelf"}</button>
        </form>
        <p className="auth-switch">New to Between Pages? <Link to="/register">Create an account</Link></p>
      </div>
    </AuthPage>
  );
}
