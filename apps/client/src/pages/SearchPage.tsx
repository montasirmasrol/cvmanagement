import { useEffect, useState } from "react";
import { Alert } from "react-bootstrap";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, getErrorMessage } from "../api/client";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";

export function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get("q") || "";
  const [data, setData] = useState<any>({ positions: [], cvs: [], tags: [], users: [] });
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (!q) return;
    api
      .get("/search", { params: { q } })
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, [q]);

  return (
    <>
      <PageHeader title="Search" subtitle={`Results for “${q}”`} />
      {error && <Alert variant="danger">{error}</Alert>}

      <h2 className="h5 mt-3">Positions</h2>
      <DataTable
        rows={data.positions || []}
        selectedIds={[]}
        onSelectionChange={() => undefined}
        onActivate={(p) => navigate(`/positions/${p.id}`)}
        columns={[
          { key: "title", header: "Title", render: (p) => <Link to={`/positions/${p.id}`}>{p.title}</Link> },
          { key: "company", header: "Company", render: (p) => p.company || "—" },
          { key: "cvs", header: "CVs", render: (p) => p._count?.cvs ?? 0 },
        ]}
      />

      <h2 className="h5 mt-4">CVs</h2>
      <DataTable
        rows={data.cvs || []}
        selectedIds={[]}
        onSelectionChange={() => undefined}
        onActivate={(cv) => navigate(`/cvs/${cv.id}`)}
        columns={[
          { key: "candidate", header: "Candidate", render: (cv) => cv.candidate?.displayName },
          { key: "position", header: "Position", render: (cv) => cv.position?.title },
          { key: "likes", header: "Likes", render: (cv) => cv.likes?.length ?? 0 },
        ]}
      />

      <h2 className="h5 mt-4">Tags</h2>
      <div className="tag-cloud surface-card">
        {(data.tags || []).map((tag: any) => (
          <Link key={tag.id} to={`/positions?tag=${encodeURIComponent(tag.name)}`}>{tag.name}</Link>
        ))}
        {!(data.tags || []).length && <span className="text-muted">No tags</span>}
      </div>
    </>
  );
}
