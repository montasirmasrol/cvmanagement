import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Form, Modal, Nav, Tab } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, getErrorMessage } from "../api/client";
import { apiOrigin } from "../api/urls";
import { AttributeValueInput } from "../components/AttributeValueInput";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";
import { TagInput } from "../components/TagInput";

function ProjectsTab({
  projects,
  onAdd,
  onEdit,
  onDelete,
}: {
  projects: any[];
  onAdd: () => void;
  onEdit: (p: any) => void;
  onDelete: (id: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const selectedOne = selected.length === 1 ? selected[0] : null;
  const row = projects.find((p) => p.id === selectedOne);

  return (
    <>
      <div className="table-toolbar">
        <Button size="sm" onClick={onAdd}>Add project</Button>
        <Button size="sm" variant="outline-primary" disabled={!row} onClick={() => row && onEdit(row)}>Edit</Button>
        <Button size="sm" variant="outline-danger" disabled={!selectedOne} onClick={() => selectedOne && onDelete(selectedOne)}>Delete</Button>
        <span className="text-muted small ms-auto">Selected: {selected.length}</span>
      </div>
      <DataTable
        rows={projects}
        selectedIds={selected}
        onSelectionChange={setSelected}
        columns={[
          { key: "name", header: "Name", render: (p) => p.name },
          { key: "period", header: "Period", render: (p) => `${p.startDate ? String(p.startDate).slice(0, 10) : "?"} – ${p.endDate ? String(p.endDate).slice(0, 10) : "Present"}` },
          { key: "tags", header: "Tags", render: (p) => (p.tags || []).map((t: any) => t.tag.name).join(", ") },
        ]}
      />
    </>
  );
}

export function ProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [library, setLibrary] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "pending" | "saving" | "error">("idle");
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [projectForm, setProjectForm] = useState<any>(null);
  const draftRef = useRef(draft);
  const profileRef = useRef(profile);

  draftRef.current = draft;
  profileRef.current = profile;

  async function load() {
    const [me, attrs] = await Promise.all([api.get("/profile/me"), api.get("/attributes")]);
    setProfile(me.data);
    setLibrary(attrs.data);
    const map: Record<string, any> = {};
    for (const v of me.data.attributeValues || []) {
      map[v.attributeId] = { ...v };
    }
    // ensure built-ins exist in draft
    for (const a of attrs.data.filter((x: any) => x.isBuiltIn)) {
      if (!map[a.id]) map[a.id] = { attributeId: a.id, attribute: a };
    }
    setDraft(map);
    setDirty(false);
    setConflict(false);
    setSaveState("idle");
  }

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err)));
  }, []);

  useEffect(() => {
    const timer = setInterval(async () => {
      if (!dirty || !profileRef.current) return;
      setSaveState("saving");
      try {
        const values = Object.values(draftRef.current).map((v: any) => ({
          attributeId: v.attributeId || v.attribute?.id,
          version: v.version,
          valueString: v.valueString,
          valueText: v.valueText,
          valueNumber: v.valueNumber,
          valueDate: v.valueDate,
          valueDateEnd: v.valueDateEnd,
          valueBoolean: v.valueBoolean,
          valueImageUrl: v.valueImageUrl,
        }));
        const res = await api.post("/profile/me/attributes/batch", {
          values,
          profileVersion: profileRef.current.profile?.version,
        });
        setProfile((prev: any) => ({
          ...prev,
          profile: res.data.profile,
          attributeValues: res.data.attributeValues.map((v: any) => ({
            ...v,
            attribute: prev.attributeValues.find((x: any) => x.attributeId === v.attributeId)?.attribute || library.find((a) => a.id === v.attributeId),
          })),
        }));
        const map: Record<string, any> = { ...draftRef.current };
        for (const v of res.data.attributeValues) {
          map[v.attributeId] = { ...map[v.attributeId], ...v, attributeId: v.attributeId };
        }
        setDraft(map);
        setDirty(false);
        setSaveState("idle");
      } catch (err: any) {
        if (err?.response?.status === 409) {
          setConflict(true);
          setSaveState("error");
        } else {
          setSaveState("error");
          setError(getErrorMessage(err));
        }
      }
    }, 7000);
    return () => clearInterval(timer);
  }, [dirty, library]);

  const builtIns = useMemo(() => library.filter((a) => a.isBuiltIn), [library]);
  const infoAttrs = useMemo(() => {
    const ids = new Set(Object.keys(draft));
    return library.filter((a) => !a.isBuiltIn && ids.has(a.id));
  }, [library, draft]);

  function updateValue(attributeId: string, attribute: any, next: any) {
    setDraft((prev) => ({
      ...prev,
      [attributeId]: { ...prev[attributeId], ...next, attributeId, attribute: prev[attributeId]?.attribute || attribute },
    }));
    setDirty(true);
    setSaveState("pending");
  }

  async function removeAttr(attributeId: string) {
    await api.delete(`/profile/me/attributes/${attributeId}`);
    setDraft((prev) => {
      const copy = { ...prev };
      delete copy[attributeId];
      return copy;
    });
    await load();
  }

  async function addAttr(attr: any) {
    setDraft((prev) => ({ ...prev, [attr.id]: { attributeId: attr.id, attribute: attr } }));
    setShowAdd(false);
    setDirty(true);
    setSaveState("pending");
    await api.post(`/attributes/${attr.id}/use`).catch(() => undefined);
  }

  async function saveProject(e: FormEvent) {
    e.preventDefault();
    const payload = {
      name: projectForm.name,
      startDate: projectForm.startDate || null,
      endDate: projectForm.endDate || null,
      description: projectForm.description || null,
      tags: projectForm.tags || [],
      version: projectForm.version,
    };
    try {
      if (projectForm.id) await api.patch(`/projects/${projectForm.id}`, payload);
      else await api.post("/projects", payload);
      setProjectForm(null);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function deleteProject(id: string) {
    if (!confirm("Delete project?")) return;
    await api.delete(`/projects/${id}`);
    await load();
  }

  function downloadBadges() {
    window.open(`${apiOrigin()}/api/profile/me/badges.svg`, "_blank");
  }

  if (!profile) return <div className="text-muted">Loading profile…</div>;

  return (
    <>
      <PageHeader
        title={profile.displayName || profile.email}
        subtitle="Personal profile with auto-save and optimistic locking."
        actions={<span className={`autosave-pill ${saveState}`}>{saveState === "saving" ? t("autosaveSaving") : dirty ? t("autosavePending") : t("autosaveIdle")}</span>}
      />
      {error && <Alert variant="danger">{error}</Alert>}
      {conflict && (
        <Alert variant="warning">
          {t("conflict")}{" "}
          <Button size="sm" variant="outline-dark" onClick={() => load()}>Reload</Button>
        </Alert>
      )}

      <div className="surface-card mb-3">
        <div className="d-flex justify-content-between align-items-center mb-2">
          <h2 className="h5 mb-0">{t("badges")}</h2>
          <Button size="sm" variant="outline-secondary" onClick={downloadBadges}>{t("downloadBadges")}</Button>
        </div>
        <div className="badge-panel">
          {(profile.badges || []).map((ub: any) => (
            <div key={ub.id} className="badge-chip">
              <div className="icon">{ub.badge.icon.slice(0, 2).toUpperCase()}</div>
              <div className="fw-semibold small">{ub.badge.name}</div>
              <div className="text-muted" style={{ fontSize: 11 }}>{ub.badge.description}</div>
            </div>
          ))}
          {!(profile.badges || []).length && <div className="text-muted">{t("empty")}</div>}
        </div>
      </div>

      <Tab.Container defaultActiveKey="me">
        <Nav variant="tabs" className="mb-3">
          <Nav.Item><Nav.Link eventKey="me">{t("me")}</Nav.Link></Nav.Item>
          <Nav.Item><Nav.Link eventKey="info">{t("info")}</Nav.Link></Nav.Item>
          <Nav.Item><Nav.Link eventKey="projects">{t("projects")}</Nav.Link></Nav.Item>
          <Nav.Item><Nav.Link eventKey="cvs">{t("cvs")}</Nav.Link></Nav.Item>
        </Nav>
        <Tab.Content>
          <Tab.Pane eventKey="me">
            <div className="surface-card d-grid gap-3">
              {builtIns.map((attr) => (
                <Form.Group key={attr.id}>
                  <Form.Label>{attr.name}</Form.Label>
                  <AttributeValueInput
                    attribute={attr}
                    value={draft[attr.id] || {}}
                    onChange={(next) => updateValue(attr.id, attr, next)}
                  />
                </Form.Group>
              ))}
            </div>
          </Tab.Pane>
          <Tab.Pane eventKey="info">
            <div className="table-toolbar">
              <Button size="sm" onClick={() => setShowAdd(true)}>Add from library</Button>
            </div>
            <div className="surface-card d-grid gap-3">
              {infoAttrs.map((attr) => (
                <div key={attr.id}>
                  <div className="d-flex justify-content-between">
                    <Form.Label className="mb-1">{attr.name}</Form.Label>
                    <Button size="sm" variant="link" className="text-danger" onClick={() => removeAttr(attr.id)}>Remove</Button>
                  </div>
                  <AttributeValueInput attribute={attr} value={draft[attr.id] || {}} onChange={(next) => updateValue(attr.id, attr, next)} />
                </div>
              ))}
              {!infoAttrs.length && <div className="text-muted">{t("empty")}</div>}
            </div>
          </Tab.Pane>
          <Tab.Pane eventKey="projects">
            <ProjectsTab
              projects={profile.projects || []}
              onAdd={() => setProjectForm({ name: "", tags: [], description: "", startDate: "", endDate: "" })}
              onEdit={(p) => setProjectForm({
                id: p.id,
                name: p.name,
                description: p.description || "",
                startDate: p.startDate ? String(p.startDate).slice(0, 10) : "",
                endDate: p.endDate ? String(p.endDate).slice(0, 10) : "",
                tags: (p.tags || []).map((x: any) => x.tag.name),
                version: p.version,
              })}
              onDelete={deleteProject}
            />
          </Tab.Pane>
          <Tab.Pane eventKey="cvs">
            <DataTable
              rows={profile.cvs || []}
              selectedIds={[]}
              onSelectionChange={() => undefined}
              onActivate={(cv) => navigate(`/cvs/${cv.id}`)}
              columns={[
                { key: "position", header: "Position", render: (cv) => <Link to={`/cvs/${cv.id}`}>{cv.position?.title}</Link> },
                { key: "status", header: "Status", render: (cv) => cv.status },
                { key: "likes", header: "Likes", render: (cv) => cv.likes?.length ?? 0 },
              ]}
            />
          </Tab.Pane>
        </Tab.Content>
      </Tab.Container>

      <Modal show={showAdd} onHide={() => setShowAdd(false)} size="lg">
        <Modal.Header closeButton><Modal.Title>Add attribute</Modal.Title></Modal.Header>
        <Modal.Body className="d-flex flex-wrap gap-2">
          {library.filter((a) => !a.isBuiltIn && !draft[a.id]).map((a) => (
            <Button key={a.id} size="sm" variant="outline-secondary" onClick={() => addAttr(a)}>{a.name}</Button>
          ))}
        </Modal.Body>
      </Modal>

      <Modal show={!!projectForm} onHide={() => setProjectForm(null)}>
        <Form onSubmit={saveProject}>
          <Modal.Header closeButton><Modal.Title>{projectForm?.id ? "Edit project" : "New project"}</Modal.Title></Modal.Header>
          <Modal.Body className="d-grid gap-2">
            <Form.Control placeholder="Name" value={projectForm?.name || ""} onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} required />
            <div className="d-flex gap-2">
              <Form.Control type="date" value={projectForm?.startDate || ""} onChange={(e) => setProjectForm({ ...projectForm, startDate: e.target.value })} />
              <Form.Control type="date" value={projectForm?.endDate || ""} onChange={(e) => setProjectForm({ ...projectForm, endDate: e.target.value })} />
            </div>
            <Form.Control as="textarea" rows={4} placeholder="Description (Markdown)" value={projectForm?.description || ""} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} />
            <TagInput value={projectForm?.tags || []} onChange={(tags) => setProjectForm({ ...projectForm, tags })} />
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setProjectForm(null)}>Cancel</Button>
            <Button type="submit" style={{ background: "#0f766e", borderColor: "#0f766e" }}>Save</Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  );
}
