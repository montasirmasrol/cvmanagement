import { FormEvent, useEffect, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/AuthContext";
import { api, getErrorMessage } from "../api/client";
import { apiOrigin } from "../api/urls";

export function LoginPage() {
  const { t } = useTranslation();
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [oauth, setOauth] = useState({ google: false, github: false });

  useEffect(() => {
    if (user) navigate("/");
  }, [user, navigate]);

  useEffect(() => {
    api.get("/auth/oauth-status").then((r) => setOauth(r.data)).catch(() => undefined);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      setError("");
      await login(email, password);
      navigate("/");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <div className="brand-mark text-white mb-3"><span className="brand-dot" />{t("appName")}</div>
        <h1>{t("heroTitle")}</h1>
        <p className="mb-0 opacity-75">{t("heroSubtitle")}</p>
      </div>
      <div className="auth-panel">
        <h2 className="h3 mb-3">{t("welcomeBack")}</h2>
        {error && <Alert variant="danger">{error}</Alert>}
        <Form onSubmit={onSubmit} className="d-grid gap-3">
          <Form.Group>
            <Form.Label>Email</Form.Label>
            <Form.Control type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Form.Group>
          <Form.Group>
            <Form.Label>Password</Form.Label>
            <Form.Control type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Form.Group>
          <Button type="submit" style={{ background: "#0f766e", borderColor: "#0f766e" }}>{t("login")}</Button>
        </Form>
        <div className="d-grid gap-2 mt-3">
          {oauth.google && (
            <Button variant="outline-secondary" onClick={() => { window.location.href = `${apiOrigin()}/api/auth/google`; }}>
              {t("continueGoogle")}
            </Button>
          )}
          {oauth.github && (
            <Button variant="outline-secondary" onClick={() => { window.location.href = `${apiOrigin()}/api/auth/github`; }}>
              {t("continueGithub")}
            </Button>
          )}
          {!oauth.google && !oauth.github && (
            <div className="small text-muted">Social login appears here once Google/GitHub credentials are set in `.env`.</div>
          )}
        </div>
        <div className="mt-3 small">
          No account? <Link to="/register">{t("register")}</Link>
        </div>
      </div>
    </div>
  );
}
