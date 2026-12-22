import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../api/axios";
import "./auth.css";
import LanguageSwitcher from "../components/LanguageSwitcher";
import ThemeSwitcher from "../components/ThemeSwitcher";

export default function Signup() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [resent, setResent] = useState(false);

  const [form, setForm] = useState({
    companyName: "",
    companyEmail: "",
    adminName: "",
    adminEmail: "",
    password: "",
  });

  // Start waking the free-tier API while the user is still typing.
  useEffect(() => {
    api.get("/health").catch(() => {});
  }, []);

  useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, [loading]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await api.post("/auth/signup", form, { timeout: 90000 });
      const data = res.data;

      if (data.needsVerification) {
        setSentTo(data.email);
        return;
      }

      localStorage.setItem("token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));

      window.location.href = "/dashboard";
    } catch (err: any) {
      if (!err.response || err.response.status >= 500) {
        setError(t("auth.serverUnavailable"));
      } else {
        const msg = err.response.data?.message;
        setError(
          (Array.isArray(msg) ? msg.join(", ") : msg) || t("auth.signupFailed"),
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setResent(false);
    await api.post("/auth/resend-verification", { email: sentTo }).catch(() => {});
    setResent(true);
  };

  if (sentTo) {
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
            <h2>{t("auth.checkInboxTitle")}</h2>
            <p className="success-text">{t("auth.checkInbox", { email: sentTo })}</p>
            <p className="muted">{t("auth.checkSpam")}</p>
            <button type="button" className="link-btn" onClick={resend}>
              {t("auth.resendLink")}
            </button>
            {resent && <p className="muted">{t("auth.linkResent")}</p>}
            <p className="footer-text">
              <Link to="/login">{t("auth.backToLogin")}</Link>
            </p>
          </div>
        </section>
      </div>
    );
  }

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
          <h2>{t("auth.signup")}</h2>
          <p className="muted">{t("auth.signupHint")}</p>
          {error && <p className="error-text">{error}</p>}

          <form onSubmit={handleSignup}>
            <div className="field">
              <label htmlFor="companyName">{t("auth.companyName")}</label>
              <input
                id="companyName"
                name="companyName"
                placeholder="Green Valley Builders"
                onChange={handleChange}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="companyEmail">{t("auth.companyEmail")}</label>
              <input
                id="companyEmail"
                name="companyEmail"
                type="email"
                placeholder="contact@greenvalley.com"
                onChange={handleChange}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="adminName">{t("auth.adminName")}</label>
              <input
                id="adminName"
                name="adminName"
                placeholder="Admin User"
                onChange={handleChange}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="adminEmail">{t("auth.adminEmail")}</label>
              <input
                id="adminEmail"
                name="adminEmail"
                type="email"
                placeholder="admin@greenvalley.com"
                onChange={handleChange}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">{t("auth.password")}</label>
              <input
                id="password"
                name="password"
                type="password"
                placeholder={t("auth.minPassword")}
                onChange={handleChange}
                required
              />
            </div>
            <button className="primary-btn" disabled={loading} type="submit">
              {loading ? t("common.saving") : t("auth.signup")}
            </button>
            {slow && <p className="muted auth-wait-hint">{t("auth.serverWaking")}</p>}
          </form>

          <p className="footer-text">
            {t("auth.hasAccount")} <Link to="/login">{t("auth.login")}</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
