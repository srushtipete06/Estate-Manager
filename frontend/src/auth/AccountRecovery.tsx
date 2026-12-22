import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../api/axios";
import "./auth.css";
import LanguageSwitcher from "../components/LanguageSwitcher";
import ThemeSwitcher from "../components/ThemeSwitcher";

/** Same two-panel layout as Login / Signup. */
function AuthShell({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="auth-container">
      <div className="auth-controls">
        <ThemeSwitcher compact />
        <LanguageSwitcher compact />
      </div>
      <section className="auth-hero" aria-label={t("nav.brand")}>
        <span className="logo-mark" aria-hidden />
        <h1>{t("nav.brand")}</h1>
        <p className="subtitle">{t("auth.subtitle")}</p>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <h2>{title}</h2>
          {hint && <p className="muted">{hint}</p>}
          {children}
        </div>
      </section>
    </div>
  );
}

function errorMessage(err: any, t: (k: string) => string, fallback: string) {
  if (!err?.response || err.response.status >= 500) return t("auth.serverUnavailable");
  const msg = err.response.data?.message;
  return (Array.isArray(msg) ? msg.join(", ") : msg) || t(fallback);
}

/** /forgot-password — asks for an email and sends a reset link. */
export function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/health").catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email }, { timeout: 90000 });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err, t, "auth.requestFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title={t("auth.forgotTitle")} hint={sent ? undefined : t("auth.forgotHint")}>
      {sent ? (
        <p className="success-text">{t("auth.resetSent")}</p>
      ) : (
        <form onSubmit={submit}>
          {error && <p className="error-text">{error}</p>}
          <div className="field">
            <label htmlFor="forgot-email">{t("auth.email")}</label>
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          <button className="primary-btn" disabled={loading} type="submit">
            {loading ? t("common.loading") : t("auth.sendResetLink")}
          </button>
        </form>
      )}
      <p className="footer-text">
        <Link to="/login">{t("auth.backToLogin")}</Link>
      </p>
    </AuthShell>
  );
}

/** /reset-password?token=… — sets a new password. */
export function ResetPassword() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError(t("auth.minPassword"));
    if (password !== confirm) return setError(t("auth.passwordsDontMatch"));
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, password }, { timeout: 90000 });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, t, "auth.requestFailed"));
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthShell title={t("auth.resetTitle")}>
        <p className="error-text">{t("auth.linkInvalid")}</p>
        <p className="footer-text">
          <Link to="/forgot-password">{t("auth.requestNewLink")}</Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("auth.resetTitle")} hint={done ? undefined : t("auth.resetHint")}>
      {done ? (
        <>
          <p className="success-text">{t("auth.resetDone")}</p>
          <p className="footer-text">
            <Link to="/login">{t("auth.login")}</Link>
          </p>
        </>
      ) : (
        <form onSubmit={submit}>
          {error && <p className="error-text">{error}</p>}
          <div className="field">
            <label htmlFor="reset-password">{t("auth.newPassword")}</label>
            <input
              id="reset-password"
              type="password"
              placeholder={t("auth.minPassword")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
            />
          </div>
          <div className="field">
            <label htmlFor="reset-confirm">{t("auth.confirmPassword")}</label>
            <input
              id="reset-confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              autoComplete="new-password"
            />
          </div>
          <button className="primary-btn" disabled={loading} type="submit">
            {loading ? t("common.saving") : t("auth.setNewPassword")}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

/** /verify-email?token=… — confirms the address from the signup email. */
export function VerifyEmail() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [state, setState] = useState<"working" | "done" | "error">(token ? "working" : "error");
  const [error, setError] = useState(token ? "" : t("auth.linkInvalid"));
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true; // StrictMode runs effects twice; the token is single-use.
    api
      .post("/auth/verify-email", { token }, { timeout: 90000 })
      .then(() => setState("done"))
      .catch((err) => {
        setError(errorMessage(err, t, "auth.linkInvalid"));
        setState("error");
      });
  }, [token, t]);

  return (
    <AuthShell title={t("auth.verifyTitle")}>
      {state === "working" && <p className="muted">{t("auth.verifying")}</p>}
      {state === "done" && <p className="success-text">{t("auth.verifyDone")}</p>}
      {state === "error" && <p className="error-text">{error}</p>}
      <p className="footer-text">
        <Link to="/login">{state === "done" ? t("auth.login") : t("auth.backToLogin")}</Link>
      </p>
    </AuthShell>
  );
}
