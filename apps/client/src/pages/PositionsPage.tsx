import { useEffect, useState } from "react";
import { Alert, Button } from "react-bootstrap";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, getErrorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";

export function PositionsPage() {
  const { t } = useTranslation();
  const [positions, setPositions] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tagFilter = params.get("tag") || "";

  async function load() {
    try {
      const res = await api.get("/positions", { params: tagFilter ? { q: tagFilter } : {} });
      setPositions(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    load();
  }, [tagFilter]);

  const selectedOne = selected.length === 1 ? selected[0] : null;

  async function duplicateSelected() {
    if (!selectedOne) return;
    try {
      const res = await api.post(`/positions/${selectedOne}/duplicate`);
      navigate(`/positions/${res.data.id}/edit`);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function deleteSelected() {
    if (!confirm("Delete selected positions?")) return;
    try {
      await Promise.all(selected.map((id) => api.delete(`/positions/${id}`)));
      setSelected([]);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title={t("positions")}
        subtitle="Shared position templates with custom attributes and access rules."
        actions={
          hasRole("RECRUITER") ? (
            <Button style={{ background: "#0f766e", borderColor: "#0f766e" }} onClick={() => navigate("/positions/new")}>
              {t("create")}
            </Button>
          ) : undefined
        }
      />
      {error && <Alert variant="danger">{error}</Alert>}
      {tagFilter && <Alert variant="info">Filtered by tag: <strong>{tagFilter}</strong></Alert>}
      <div className="table-toolbar">
        <Button size="sm" disabled={!selectedOne} onClick={() => navigate(`/positions/${selectedOne}`)}>{t("view")}</Button>
        {hasRole("RECRUITER") && (
          <>
            <Button size="sm" variant="outline-primary" disabled={!selectedOne} onClick={() => navigate(`/positions/${selectedOne}/edit`)}>{t("edit")}</Button>
            <Button size="sm" variant="outline-secondary" disabled={!selectedOne} onClick={duplicateSelected}>{t("duplicate")}</Button>
            <Button size="sm" variant="outline-danger" disabled={!selected.length} onClick={deleteSelected}>{t("delete")}</Button>
          </>
        )}
        <span className="text-muted small ms-auto">{t("selected")}: {selected.length}</span>
      </div>
      <DataTable
        rows={positions}
        selectedIds={selected}
        onSelectionChange={setSelected}
        onActivate={(p) => navigate(`/positions/${p.id}`)}
        columns={[
          { key: "title", header: "Title", render: (p) => <strong>{p.title}</strong> },
          { key: "company", header: "Company", render: (p) => p.company || "—" },
          { key: "level", header: "Level", render: (p) => p.level || "—" },
          { key: "access", header: "Access", render: (p) => (p.accessible === false ? "Restricted" : p.accessType || "Public") },
          { key: "cvs", header: "CVs", render: (p) => p._count?.cvs ?? 0 },
        ]}
      />
    </>
  );
}
