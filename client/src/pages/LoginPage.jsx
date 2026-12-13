import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

export default function LoginPage() {
  const { user, token, login, register, sessionMessage, clearSessionMessage } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const destination = location.state?.from?.pathname
    ? `${location.state.from.pathname}${location.state.from.search || ""}`
    : "/";

  if (token && user) {
    return <Navigate to={destination} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    clearSessionMessage();
    try {
      if (mode === "login") {
        await login({ email, password });
      } else {
        await register({ email, password });
      }
      navigate(destination, { replace: true });
    } catch (err) {
      setError({
        message: err?.message || "Authentication failed.",
        details: Array.isArray(err?.details) ? err.details : [],
      });
    } finally {
      setBusy(false);
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError(null);
    clearSessionMessage();
  }

  return (
    <>
      <header>
        <strong>Reading List</strong>
        <span>MULTI-USER AUTHENTICATION</span>
      </header>
      <main className="auth-main">
        <section className="auth-card">
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={mode === "login" ? "" : "secondary"}
              disabled={busy}
              onClick={() => switchMode("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={mode === "register" ? "" : "secondary"}
              disabled={busy}
              onClick={() => switchMode("register")}
            >
              Create account
            </button>
          </div>

          <h1>{mode === "login" ? "Sign in" : "Create account"}</h1>
          <p className="note">
            {mode === "login"
              ? "Access your personal reading list and shared authors."
              : "Register a new account (passwords must be 8 characters to 72 bytes)."}
          </p>

          {sessionMessage && (
            <div role="alert" className="change-alert">
              <p>{sessionMessage}</p>
            </div>
          )}

          {error && (
            <div role="alert" className="change-alert">
              <p>{error.message}</p>
              {error.details.length > 0 && (
                <ul>
                  {error.details.map((detail, idx) => (
                    <li key={idx}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <fieldset disabled={busy}>
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  name="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  required
                  minLength={mode === "register" ? 8 : undefined}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <button type="submit" disabled={busy}>
                {busy
                  ? "Submitting…"
                  : mode === "login"
                    ? "Sign in"
                    : "Register & sign in"}
              </button>
            </fieldset>
          </form>
        </section>
      </main>
    </>
  );
}
