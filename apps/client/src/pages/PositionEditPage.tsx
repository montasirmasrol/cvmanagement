import { FormEvent, useEffect, useMemo, useState } from "react";
import { Alert, Button, Form, Table } from "react-bootstrap";
import { useNavigate, useParams } from "react-router-dom";
import { api, getErrorMessage } from "../api/client";
import { PageHeader } from "../components/PageHeader";
import { TagInput } from "../components/TagInput";

const OPERATORS: Record<string, string[]> = {
  STRING: ["EQUALS", "NOT_EQUALS", "CONTAINS"],
  TEXT: ["CONTAINS"],
  NUMERIC: ["EQUALS", "GREATER_THAN", "GREATER_THAN_OR_EQUAL", "LESS_THAN", "LESS_THAN_OR_EQUAL"],
  BOOLEAN: ["CHECKED", "NOT_CHECKED"],
  SELECT: ["EQUALS", "NOT_EQUALS", "IN"],
  DATE: ["EQUALS", "GREATER_THAN", "LESS_THAN"],
  PERIOD: ["EQUALS"],
  IMAGE: ["EQUALS"],
};

export function PositionEditPage() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(1);
  const [title, setTitle] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [company, setCompany] = useState("");
  const [level, setLevel] = useState("");
  const [accessType, setAccessType] = useState<"PUBLIC" | "RESTRICTED">("PUBLIC");
  const [maxProjects, setMaxProjects] = useState(3);
  const [projectTags, setProjectTags] = useState<string[]>([]);
  const [selectedAttrs, setSelectedAttrs] = useState<{ attributeId: string; required: boolean; sortOrder: number; name?: string; type?: string }[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [library, setLibrary] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [recent, setRecent] = useState<any[]>([]);
  const [prefix, setPrefix] = useState("");
  const [categoryId, setCategoryId] = useState("");

  async function loadLibrary() {
    const [attrs, cats, rec] = await Promise.all([
      api.get("/attributes", { params: { prefix: prefix || undefined, categoryId: categoryId || undefined } }),
      api.get("/attributes/categories"),
      api.get("/attributes/recent").catch(() => ({ data: [] })),
    ]);
    setLibrary(attrs.data);
    setCategories(cats.data);
    setRecent(rec.data);
  }

  useEffect(() => {
    loadLibrary().catch((err) => setError(getErrorMessage(err)));
  }, [prefix, categoryId]);

  useEffect(() => {
    if (isNew) return;
    api
      .get(`/positions/${id}`)
      .then((res) => {
        const p = res.data;
        setTitle(p.title);
        setShortDescription(p.shortDescription);
        setCompany(p.company || "");
        setLevel(p.level || "");
        setAccessType(p.accessType);
        setMaxProjects(p.maxProjects);
        setVersion(p.version);
        setProjectTags((p.projectTags || []).map((pt: any) => pt.tag.name));
        setSelectedAttrs(
          (p.attributes || []).map((a: any) => ({
            attributeId: a.attributeId,
            required: a.required,
            sortOrder: a.sortOrder,
            name: a.attribute.name,
            type: a.attribute.type,
          }))
        );
        setRules(
          (p.accessRules || []).map((r: any) => ({
            attributeId: r.attributeId,
            operator: r.operator,
            valueString: r.valueString,
            valueNumber: r.valueNumber,
            valueBoolean: r.valueBoolean,
            valueDate: r.valueDate ? String(r.valueDate).slice(0, 10) : "",
            attrType: r.attribute?.type,
          }))
        );
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, [id, isNew]);

  const attrMap = useMemo(() => new Map(library.map((a) => [a.id, a])), [library]);

  function addAttribute(attr: any) {
    if (selectedAttrs.some((a) => a.attributeId === attr.id)) return;
    setSelectedAttrs((prev) => [
      ...prev,
      { attributeId: attr.id, required: true, sortOrder: prev.length, name: attr.name, type: attr.type },
    ]);
    api.post(`/attributes/${attr.id}/use`).catch(() => undefined);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const payload = {
      title,
      shortDescription,
      company: company || null,
      level: level || null,
      accessType,
      maxProjects,
      attributes: selectedAttrs.map((a, i) => ({ attributeId: a.attributeId, required: a.required, sortOrder: i })),
      accessRules: rules.map((r) => ({
        attributeId: r.attributeId,
        operator: r.operator,
        valueString: r.valueString || null,
        valueNumber: r.valueNumber != null && r.valueNumber !== "" ? Number(r.valueNumber) : null,
        valueBoolean: r.valueBoolean ?? null,
        valueDate: r.valueDate || null,
      })),
      projectTags,
      ...(isNew ? {} : { version }),
    };
    try {
      setError("");
      const res = isNew ? await api.post("/positions", payload) : await api.patch(`/positions/${id}`, payload);
      navigate(`/positions/${res.data.id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader title={isNew ? "Create position" : "Edit position"} subtitle="Configure template attributes, access rules, and project filters." />
      {error && <Alert variant="danger">{error}</Alert>}
      <Form onSubmit={onSubmit} className="surface-card d-grid gap-3">
        <div className="row g-3">
          <div className="col-md-6"><Form.Group><Form.Label>Title</Form.Label><Form.Control value={title} onChange={(e) => setTitle(e.target.value)} required /></Form.Group></div>
          <div className="col-md-3"><Form.Group><Form.Label>Company</Form.Label><Form.Control value={company} onChange={(e) => setCompany(e.target.value)} /></Form.Group></div>
          <div className="col-md-3">
            <Form.Group>
              <Form.Label>Level</Form.Label>
              <Form.Select value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="">—</option>
                {["Junior", "Middle", "Senior", "C-level"].map((l) => <option key={l}>{l}</option>)}
              </Form.Select>
            </Form.Group>
          </div>
          <div className="col-12"><Form.Group><Form.Label>Short description</Form.Label><Form.Control as="textarea" rows={3} value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} required /></Form.Group></div>
          <div className="col-md-4">
            <Form.Group>
              <Form.Label>Access</Form.Label>
              <Form.Select value={accessType} onChange={(e) => setAccessType(e.target.value as any)}>
                <option value="PUBLIC">Public</option>
                <option value="RESTRICTED">Restricted</option>
              </Form.Select>
            </Form.Group>
          </div>
          <div className="col-md-4"><Form.Group><Form.Label>Max projects on CV</Form.Label><Form.Control type="number" min={0} value={maxProjects} onChange={(e) => setMaxProjects(Number(e.target.value))} /></Form.Group></div>
          <div className="col-md-12"><Form.Label>Project tags filter</Form.Label><TagInput value={projectTags} onChange={setProjectTags} /></div>
        </div>

        <hr />
        <h3 className="h5">Template attributes</h3>
        <div className="d-flex gap-2 flex-wrap mb-2">
          <Form.Control style={{ maxWidth: 200 }} placeholder="Prefix lookup" value={prefix} onChange={(e) => setPrefix(e.target.value)} />
          <Form.Select style={{ maxWidth: 220 }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Form.Select>
        </div>
        {!!recent.length && (
          <div className="mb-2">
            <div className="small text-muted mb-1">Recently used</div>
            <div className="d-flex flex-wrap gap-1">
              {recent.map((a) => (
                <Button key={a.id} size="sm" variant="outline-secondary" type="button" onClick={() => addAttribute(a)}>{a.name}</Button>
              ))}
            </div>
          </div>
        )}
        <div className="d-flex flex-wrap gap-1 mb-3" style={{ maxHeight: 140, overflow: "auto" }}>
          {library.map((a) => (
            <Button key={a.id} size="sm" variant="outline-teal" type="button" style={{ borderColor: "#0f766e", color: "#0f766e" }} onClick={() => addAttribute(a)}>
              {a.name}
            </Button>
          ))}
        </div>
        <Table size="sm" bordered>
          <thead><tr><th>Attribute</th><th>Required</th><th></th></tr></thead>
          <tbody>
            {selectedAttrs.map((a, idx) => (
              <tr key={a.attributeId}>
                <td>{a.name || attrMap.get(a.attributeId)?.name || a.attributeId}</td>
                <td><Form.Check checked={a.required} onChange={(e) => setSelectedAttrs((prev) => prev.map((x, i) => (i === idx ? { ...x, required: e.target.checked } : x)))} /></td>
                <td><Button size="sm" variant="outline-danger" type="button" onClick={() => setSelectedAttrs((prev) => prev.filter((_, i) => i !== idx))}>Remove</Button></td>
              </tr>
            ))}
          </tbody>
        </Table>

        {accessType === "RESTRICTED" && (
          <>
            <hr />
            <h3 className="h5">Access rules</h3>
            <Button size="sm" variant="outline-secondary" type="button" className="mb-2" onClick={() => setRules((r) => [...r, { attributeId: selectedAttrs[0]?.attributeId || "", operator: "EQUALS", valueString: "" }])}>
              Add rule
            </Button>
            {rules.map((rule, idx) => {
              const attr = attrMap.get(rule.attributeId) || selectedAttrs.find((a) => a.attributeId === rule.attributeId);
              const type = (attr as any)?.type || rule.attrType || "STRING";
              return (
                <div key={idx} className="row g-2 align-items-end mb-2">
                  <div className="col-md-4">
                    <Form.Select value={rule.attributeId} onChange={(e) => setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, attributeId: e.target.value } : r)))}>
                      <option value="">Attribute…</option>
                      {selectedAttrs.map((a) => <option key={a.attributeId} value={a.attributeId}>{a.name || a.attributeId}</option>)}
                    </Form.Select>
                  </div>
                  <div className="col-md-3">
                    <Form.Select value={rule.operator} onChange={(e) => setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, operator: e.target.value } : r)))}>
                      {(OPERATORS[type] || OPERATORS.STRING).map((op) => <option key={op}>{op}</option>)}
                    </Form.Select>
                  </div>
                  <div className="col-md-3">
                    {type === "NUMERIC" ? (
                      <Form.Control type="number" value={rule.valueNumber ?? ""} onChange={(e) => setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, valueNumber: e.target.value } : r)))} />
                    ) : type === "BOOLEAN" ? null : (
                      <Form.Control value={rule.valueString || ""} onChange={(e) => setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, valueString: e.target.value } : r)))} />
                    )}
                  </div>
                  <div className="col-md-2"><Button size="sm" variant="outline-danger" type="button" onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}>Remove</Button></div>
                </div>
              );
            })}
          </>
        )}

        <div className="d-flex gap-2">
          <Button type="submit" style={{ background: "#0f766e", borderColor: "#0f766e" }}>Save position</Button>
          <Button variant="outline-secondary" type="button" onClick={() => navigate(-1)}>Cancel</Button>
        </div>
      </Form>
    </>
  );
}
