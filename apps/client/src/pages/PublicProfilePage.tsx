import { useEffect, useState } from "react";
import { Alert } from "react-bootstrap";
import { useParams } from "react-router-dom";
import { api, getErrorMessage } from "../api/client";
import { PageHeader } from "../components/PageHeader";

export function PublicProfilePage() {
  const { id } = useParams();
  const [user, setUser] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get(`/profile/user/${id}`)
      .then((res) => setUser(res.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  if (error) return <Alert variant="danger">{error}</Alert>;
  if (!user) return <div className="text-muted">Loading…</div>;

  return (
    <>
      <PageHeader title={user.displayName || user.email} subtitle={user.limited ? "Public profile summary" : "Full profile (admin/owner)"} />
      <div className="surface-card">
        <div><strong>Email:</strong> {user.email}</div>
        <div className="mt-2"><strong>Member since:</strong> {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"}</div>
        <div className="badge-panel mt-3">
          {(user.badges || []).map((ub: any) => (
            <div key={ub.id} className="badge-chip">
              <div className="icon">{ub.badge.icon.slice(0, 2).toUpperCase()}</div>
              <div className="fw-semibold small">{ub.badge.name}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
