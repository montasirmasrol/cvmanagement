import { useEffect, useState } from "react";
import { Alert, Button } from "react-bootstrap";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, getErrorMessage } from "../api/client";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";

export function PositionCVsPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const [rows, setRows] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function load() {
    const res = await api.get(`/positions/${id}/cvs`);
    setRows(res.data);
  }

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  const selectedOne = selected.length === 1 ? selected[0] : null;

  async function exportExcel() {
    try {
      const res = await api.get(`/positions/${id}/cvs/export`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = "position-cvs.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader title="Published CVs" subtitle="Recruiter read-only review list for this position." />
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="table-toolbar">
        <Button size="sm" disabled={!selectedOne} onClick={() => navigate(`/cvs/${selectedOne}`)}>{t("view")}</Button>
        <Button size="sm" variant="outline-success" onClick={exportExcel}>{t("export")}</Button>
        <span className="text-muted small ms-auto">{t("selected")}: {selected.length}</span>
      </div>
      <DataTable
        rows={rows}
        selectedIds={selected}
        onSelectionChange={setSelected}
        onActivate={(cv) => navigate(`/cvs/${cv.id}`)}
        columns={[
          { key: "name", header: "Candidate", render: (cv) => cv.candidate?.displayName || cv.candidate?.email },
          { key: "email", header: "Email", render: (cv) => cv.candidate?.email },
          { key: "likes", header: "Likes", render: (cv) => cv.likes?.length ?? 0 },
          { key: "published", header: "Published", render: (cv) => (cv.publishedAt ? new Date(cv.publishedAt).toLocaleString() : "—") },
        ]}
      />
    </>
  );
}
