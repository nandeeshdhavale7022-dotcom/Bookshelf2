import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthPage from "../components/AuthPage";
import { useAuth } from "../context/useAuth";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await register(form);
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
        <span className="eyebrow">Start a new chapter</span>
        <h2>Make this shelf yours.</h2>
        <p className="auth-subtitle">Create your free account and get reading.</p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="name">Your name</label>
            <input id="name" autoComplete="name" required maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="form-field">
            <label htmlFor="email">Email address</label>
            <input id="email" type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </div>
          <div className="form-field">
            <label htmlFor="password">Password <span className="muted">(at least 8 characters)</span></label>
            <input id="password" type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
          </div>
          <button className="button button-primary auth-submit" disabled={busy}>{busy ? "Creating your account…" : "Create account"}</button>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
      </div>
    </AuthPage>
  );
}
