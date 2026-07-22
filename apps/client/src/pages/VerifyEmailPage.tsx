import { useEffect, useState } from "react";
import { Alert, Spinner } from "react-bootstrap";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, getErrorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";

export function VerifyEmailPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const token = params.get("token");
    if (!token) {
      setError("Missing verification token.");
      return;
    }
    api
      .post("/auth/verify-email", { token })
      .then(async () => {
        await refresh();
        setDone(true);
        setTimeout(() => navigate("/profile"), 1200);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, [params, refresh, navigate]);

  return (
    <div className="auth-panel mx-auto" style={{ maxWidth: 480 }}>
      <h1 className="h3">{t("verifyEmail")}</h1>
      {!done && !error && (
        <div className="d-flex align-items-center gap-2 text-muted">
          <Spinner size="sm" /> Verifying…
        </div>
      )}
      {done && <Alert variant="success">Email verified. Redirecting…</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
    </div>
  );
}
