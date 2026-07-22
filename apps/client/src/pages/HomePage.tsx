import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, getErrorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";
import { Alert } from "react-bootstrap";

export function HomePage() {
  const { t } = useTranslation();
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [latest, setLatest] = useState<any[]>([]);
  const [popular, setPopular] = useState<any[]>([]);
  const [tags, setTags] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api.get("/statistics/public"),
      api.get("/positions/latest"),
      api.get("/positions/popular"),
      api.get("/statistics/tags"),
    ])
      .then(([s, l, p, tg]) => {
        setStats(s.data);
        setLatest(l.data);
        setPopular(p.data);
        setTags(tg.data);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  const columns = [
    { key: "title", header: "Title", render: (p: any) => <strong>{p.title}</strong> },
    { key: "company", header: "Company", render: (p: any) => p.company || "—" },
    { key: "level", header: "Level", render: (p: any) => p.level || "—" },
    { key: "cvs", header: "CVs", render: (p: any) => p._count?.cvs ?? p.cvCount ?? 0 },
  ];

  return (
    <>
      <PageHeader title={t("appName")} subtitle={t("heroSubtitle")} />
      {error && <Alert variant="danger">{error}</Alert>}

      <div className="surface-card mb-4">
        <h2 className="h5 mb-3">{t("statistics")}</h2>
        <div className="stat-grid">
          <div className="stat-tile"><div className="label">CVs (24h)</div><div className="value">{stats?.cvsLast24h ?? "—"}</div></div>
          <div className="stat-tile"><div className="label">Positions</div><div className="value">{stats?.totalPositions ?? "—"}</div></div>
          <div className="stat-tile"><div className="label">Candidates</div><div className="value">{stats?.totalCandidates ?? "—"}</div></div>
          <div className="stat-tile"><div className="label">Recruiters</div><div className="value">{stats?.totalRecruiters ?? "—"}</div></div>
          <div className="stat-tile"><div className="label">Published CVs</div><div className="value">{stats?.totalSubmittedCvs ?? "—"}</div></div>
        </div>
      </div>

      <div className="surface-card mb-4">
        <h2 className="h5 mb-3">{t("tagCloud")}</h2>
        <div className="tag-cloud">
          {tags.map((tag) => (
            <Link
              key={tag.id}
              to={hasRole("RECRUITER") ? `/search?q=${encodeURIComponent(tag.name)}` : `/positions?tag=${encodeURIComponent(tag.name)}`}
              style={{ fontSize: `${0.85 + Math.min(tag.weight, 12) * 0.05}rem` }}
            >
              {tag.name}
            </Link>
          ))}
          {!tags.length && <span className="text-muted">{t("empty")}</span>}
        </div>
      </div>

      <h2 className="h5 mb-2">{t("latestPositions")}</h2>
      <DataTable
        rows={latest}
        selectedIds={[]}
        onSelectionChange={() => undefined}
        onActivate={(p) => navigate(`/positions/${p.id}`)}
        columns={columns}
      />

      <h2 className="h5 mb-2 mt-4">{t("popularPositions")}</h2>
      <DataTable
        rows={popular}
        selectedIds={[]}
        onSelectionChange={() => undefined}
        onActivate={(p) => navigate(`/positions/${p.id}`)}
        columns={columns}
      />
    </>
  );
}
