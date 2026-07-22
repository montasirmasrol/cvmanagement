import { useEffect, useMemo, useState } from "react";
import { Alert, Button } from "react-bootstrap";
import { Link, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { useTranslation } from "react-i18next";
import { api, getErrorMessage } from "../api/client";
import { apiOrigin } from "../api/urls";
import { useAuth } from "../auth/AuthContext";
import { AttributeValueInput, display } from "../components/AttributeValueInput";
import { PageHeader } from "../components/PageHeader";

export function CVPage() {
  const { id } = useParams();
  const { user, hasRole } = useAuth();
  const { t } = useTranslation();
  const [cv, setCv] = useState<any>(null);
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");
  const [dirty, setDirty] = useState(false);

  async function load() {
    const res = await api.get(`/cvs/${id}`);
    setCv(res.data);
    const map: Record<string, any> = {};
    for (const v of res.data.values || []) map[v.attributeId] = { ...v };
    setDraft(map);
    setDirty(false);
  }

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  const isOwner = user && cv && (cv.candidateId === user.id || hasRole("ADMIN"));
  const canLike = hasRole("RECRUITER") && cv?.status === "PUBLISHED";
  const liked = cv?.likes?.some((l: any) => l.recruiterId === user?.id);

  async function saveAll() {
    if (!cv) return;
    try {
      setConflict("");
      for (const pa of cv.position.attributes) {
        const value = draft[pa.attributeId];
        if (!value) continue;
        await api.patch(`/cvs/${id}/values/${pa.attributeId}`, {
          ...value,
          version: value.version,
        });
      }
      await load();
    } catch (err: any) {
      if (err?.response?.status === 409) setConflict(t("conflict"));
      else setError(getErrorMessage(err));
    }
  }

  async function publish() {
    try {
      if (dirty) await saveAll();
      await api.patch(`/cvs/${id}/publish`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function toggleLike() {
    try {
      if (liked) await api.delete(`/cvs/${id}/like`);
      else await api.post(`/cvs/${id}/like`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function downloadPdf() {
    try {
      const res = await api.get(`/cvs/${id}/pdf`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cv.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  const missingRequired = useMemo(() => {
    if (!cv) return [];
    return (cv.position.attributes || [])
      .filter((pa: any) => pa.required && !display(pa.attribute.type, draft[pa.attributeId]))
      .map((pa: any) => pa.attribute.name);
  }, [cv, draft]);

  if (!cv) return <div className="text-muted">Loading CV…</div>;

  return (
    <>
      <PageHeader
        title={cv.position.title}
        subtitle={`${cv.candidate.displayName || cv.candidate.email} · ${cv.status} · ${cv.likes?.length || 0} likes`}
        actions={
          <>
            <Button size="sm" variant="outline-secondary" onClick={downloadPdf}>{t("downloadPdf")}</Button>
            {isOwner && (
              <Button size="sm" variant="outline-primary" disabled={!dirty} onClick={saveAll}>{t("save")}</Button>
            )}
            {isOwner && cv.status !== "PUBLISHED" && (
              <Button size="sm" style={{ background: "#0f766e", borderColor: "#0f766e" }} disabled={!!missingRequired.length} onClick={publish}>
                {t("publish")}
              </Button>
            )}
            {canLike && (
              <Button size="sm" variant={liked ? "outline-danger" : "outline-primary"} onClick={toggleLike}>
                {liked ? t("unlike") : t("like")}
              </Button>
            )}
            <Button size="sm" variant="outline-secondary" as={Link as any} to={`/positions/${cv.positionId}`}>Position</Button>
          </>
        }
      />
      {error && <Alert variant="danger">{error}</Alert>}
      {conflict && <Alert variant="warning">{conflict}</Alert>}
      {!!missingRequired.length && isOwner && (
        <Alert variant="secondary">Fill required fields before publishing: {missingRequired.join(", ")}</Alert>
      )}

      <div className="cv-document">
        <div className="d-flex justify-content-between align-items-start">
          <div>
            <div className="display-font h2 mb-1">{cv.candidate.displayName || "Candidate"}</div>
            <div className="text-muted">{cv.position.title}</div>
          </div>
          <div className="small text-muted">Online: {apiOrigin()}/cvs/{cv.id}</div>
        </div>

        <h3 className="section-title">Profile attributes</h3>
        <div className="d-grid gap-3">
          {(cv.position.attributes || []).map((pa: any) => {
            const value = draft[pa.attributeId] || {};
            const empty = !display(pa.attribute.type, value);
            return (
              <div key={pa.attributeId}>
                <div className="fw-semibold mb-1">
                  {pa.attribute.name} {pa.required && <span className="text-danger">*</span>}
                </div>
                {isOwner ? (
                  <div className={empty ? "border border-danger rounded p-2" : undefined}>
                    <AttributeValueInput
                      attribute={pa.attribute}
                      value={value}
                      onChange={(next) => {
                        setDraft((prev) => ({ ...prev, [pa.attributeId]: { ...prev[pa.attributeId], ...next, attributeId: pa.attributeId } }));
                        setDirty(true);
                      }}
                    />
                  </div>
                ) : pa.attribute.type === "TEXT" && value.valueText ? (
                  <ReactMarkdown>{value.valueText}</ReactMarkdown>
                ) : (
                  <div className={empty ? "missing-value" : undefined}>{display(pa.attribute.type, value) || "(empty)"}</div>
                )}
              </div>
            );
          })}
        </div>

        <h3 className="section-title">Projects</h3>
        {(cv.projects || []).map((cp: any) => (
          <div key={cp.id} className="mb-3">
            <div className="fw-semibold">{cp.project.name}</div>
            <div className="small text-muted">
              {cp.project.startDate ? String(cp.project.startDate).slice(0, 10) : "?"} – {cp.project.endDate ? String(cp.project.endDate).slice(0, 10) : "Present"}
              {" · "}
              {(cp.project.tags || []).map((tg: any) => tg.tag.name).join(", ")}
            </div>
            {cp.project.description && <ReactMarkdown>{cp.project.description}</ReactMarkdown>}
          </div>
        ))}
        {!(cv.projects || []).length && <div className="text-muted">No matching projects.</div>}
      </div>
    </>
  );
}
