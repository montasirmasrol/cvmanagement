import { FormEvent, useEffect, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/AuthContext";
import { api, getErrorMessage } from "../api/client";
import { apiOrigin } from "../api/urls";

export function RegisterPage() {
  const { t } = useTranslation();
  const { register, user, refresh } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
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
      setInfo("");
      const res = await api.post("/auth/register", { email, password, displayName });
      if (res.data.requiresVerification) {
        setInfo(res.data.message || "Check your email to verify your account.");
        return;
      }
      await refresh();
      navigate("/profile");
    } catch (err) {
      // fallback if AuthContext register used
      try {
        await register(email, password, displayName);
        navigate("/profile");
      } catch (err2) {
        setError(getErrorMessage(err));
      }
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <div className="brand-mark text-white mb-3"><span className="brand-dot" />{t("appName")}</div>
        <h1>{t("createAccount")}</h1>
        <p className="mb-0 opacity-75">{t("heroSubtitle")}</p>
      </div>
      <div className="auth-panel">
        <h2 className="h3 mb-3">{t("register")}</h2>
        {error && <Alert variant="danger">{error}</Alert>}
        {info && <Alert variant="success">{info}</Alert>}
        <Form onSubmit={onSubmit} className="d-grid gap-3">
          <Form.Group>
            <Form.Label>Display name</Form.Label>
            <Form.Control value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </Form.Group>
          <Form.Group>
            <Form.Label>Email</Form.Label>
            <Form.Control type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Form.Group>
          <Form.Group>
            <Form.Label>Password</Form.Label>
            <Form.Control type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
          </Form.Group>
          <Button type="submit" style={{ background: "#0f766e", borderColor: "#0f766e" }}>{t("register")}</Button>
        </Form>
        <div className="d-grid gap-2 mt-3">
          {oauth.google && <Button variant="outline-secondary" onClick={() => { window.location.href = `${apiOrigin()}/api/auth/google`; }}>{t("continueGoogle")}</Button>}
          {oauth.github && <Button variant="outline-secondary" onClick={() => { window.location.href = `${apiOrigin()}/api/auth/github`; }}>{t("continueGithub")}</Button>}
        </div>
        <div className="mt-3 small">
          Already registered? <Link to="/login">{t("login")}</Link>
        </div>
      </div>
    </div>
  );
}
