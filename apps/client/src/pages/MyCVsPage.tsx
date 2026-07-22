import { useEffect, useState } from "react";
import { Alert, Button } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, getErrorMessage } from "../api/client";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";

export function MyCVsPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function load() {
    const res = await api.get("/cvs/me");
    setRows(res.data);
  }

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err)));
  }, []);

  const selectedOne = selected.length === 1 ? selected[0] : null;

  async function deleteSelected() {
    if (!confirm("Delete selected CVs?")) return;
    await Promise.all(selected.map((id) => api.delete(`/cvs/${id}`)));
    setSelected([]);
    await load();
  }

  async function publishSelected() {
    if (!selectedOne) return;
    try {
      await api.patch(`/cvs/${selectedOne}/publish`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader title={t("myCVs")} subtitle="At most one CV per position. Publish when all required fields are filled." />
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="table-toolbar">
        <Button size="sm" disabled={!selectedOne} onClick={() => navigate(`/cvs/${selectedOne}`)}>{t("view")}</Button>
        <Button size="sm" variant="outline-success" disabled={!selectedOne} onClick={publishSelected}>{t("publish")}</Button>
        <Button size="sm" variant="outline-danger" disabled={!selected.length} onClick={deleteSelected}>{t("delete")}</Button>
        <span className="text-muted small ms-auto">{t("selected")}: {selected.length}</span>
      </div>
      <DataTable
        rows={rows}
        selectedIds={selected}
        onSelectionChange={setSelected}
        onActivate={(cv) => navigate(`/cvs/${cv.id}`)}
        columns={[
          { key: "position", header: "Position", render: (cv) => cv.position?.title },
          { key: "status", header: "Status", render: (cv) => cv.status },
          { key: "likes", header: "Likes", render: (cv) => cv.likes?.length ?? 0 },
          { key: "updated", header: "Updated", render: (cv) => new Date(cv.updatedAt).toLocaleString() },
        ]}
      />
    </>
  );
}
