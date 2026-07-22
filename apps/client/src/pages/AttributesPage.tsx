import { FormEvent, useEffect, useState } from "react";
import { Alert, Button, Form, Modal } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { api, getErrorMessage } from "../api/client";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";

const TYPES = ["STRING", "TEXT", "IMAGE", "NUMERIC", "DATE", "PERIOD", "BOOLEAN", "SELECT"];

export function AttributesPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [prefix, setPrefix] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({
    categoryId: "",
    name: "",
    description: "",
    type: "STRING",
    optionsText: "",
    minLength: "",
    maxLength: "",
    regex: "",
    minValue: "",
    maxValue: "",
  });

  async function load() {
    const [attrs, cats] = await Promise.all([
      api.get("/attributes", { params: { prefix: prefix || undefined, categoryId: categoryId || undefined } }),
      api.get("/attributes/categories"),
    ]);
    setRows(attrs.data);
    setCategories(cats.data);
  }

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err)));
  }, [prefix, categoryId]);

  const selectedOne = selected.length === 1 ? selected[0] : null;

  function openCreate() {
    setEditing(null);
    setForm({
      categoryId: categories[0]?.id || "",
      name: "",
      description: "",
      type: "STRING",
      optionsText: "",
      minLength: "",
      maxLength: "",
      regex: "",
      minValue: "",
      maxValue: "",
    });
    setShow(true);
  }

  function openEdit() {
    const row = rows.find((r) => r.id === selectedOne);
    if (!row) return;
    setEditing(row);
    setForm({
      categoryId: row.categoryId,
      name: row.name,
      description: row.description || "",
      type: row.type,
      optionsText: (row.options || []).map((o: any) => o.label).join(", "),
      minLength: row.minLength ?? "",
      maxLength: row.maxLength ?? "",
      regex: row.regex || "",
      minValue: row.minValue ?? "",
      maxValue: row.maxValue ?? "",
      version: row.version,
    });
    setShow(true);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const payload: any = {
      categoryId: form.categoryId,
      name: form.name,
      description: form.description || null,
      type: form.type,
      minLength: form.minLength === "" ? null : Number(form.minLength),
      maxLength: form.maxLength === "" ? null : Number(form.maxLength),
      regex: form.regex || null,
      minValue: form.minValue === "" ? null : Number(form.minValue),
      maxValue: form.maxValue === "" ? null : Number(form.maxValue),
      options:
        form.type === "SELECT"
          ? String(form.optionsText)
              .split(",")
              .map((s: string) => s.trim())
              .filter(Boolean)
              .map((label: string) => ({ label, value: label }))
          : undefined,
    };
    try {
      if (editing) {
        await api.patch(`/attributes/${editing.id}`, { ...payload, version: form.version });
      } else {
        await api.post("/attributes", payload);
      }
      setShow(false);
      setSelected([]);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function deleteSelected() {
    if (!confirm("Delete selected attributes?")) return;
    try {
      await Promise.all(selected.map((id) => api.delete(`/attributes/${id}`)));
      setSelected([]);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader title={t("attributes")} subtitle="Reusable attribute library with categories, types, and validators." />
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="d-flex gap-2 mb-2 flex-wrap">
        <Form.Control style={{ maxWidth: 200 }} placeholder="Prefix…" value={prefix} onChange={(e) => setPrefix(e.target.value)} />
        <Form.Select style={{ maxWidth: 220 }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Form.Select>
      </div>
      <div className="table-toolbar">
        <Button size="sm" onClick={openCreate}>{t("create")}</Button>
        <Button size="sm" variant="outline-primary" disabled={!selectedOne} onClick={openEdit}>{t("edit")}</Button>
        <Button size="sm" variant="outline-danger" disabled={!selected.length} onClick={deleteSelected}>{t("delete")}</Button>
        <span className="text-muted small ms-auto">{t("selected")}: {selected.length}</span>
      </div>
      <DataTable
        rows={rows}
        selectedIds={selected}
        onSelectionChange={setSelected}
        columns={[
          { key: "name", header: "Name", render: (r) => <><strong>{r.name}</strong>{r.isBuiltIn && <span className="badge bg-secondary ms-2">built-in</span>}</> },
          { key: "category", header: "Category", render: (r) => r.category?.name },
          { key: "type", header: "Type", render: (r) => r.type },
          { key: "validators", header: "Tuning", render: (r) => [r.minLength, r.maxLength, r.regex, r.minValue, r.maxValue].filter((x) => x != null && x !== "").join(" · ") || "—" },
        ]}
      />

      <Modal show={show} onHide={() => setShow(false)} size="lg">
        <Form onSubmit={save}>
          <Modal.Header closeButton><Modal.Title>{editing ? "Edit attribute" : "Create attribute"}</Modal.Title></Modal.Header>
          <Modal.Body className="d-grid gap-3">
            <Form.Group><Form.Label>Name</Form.Label><Form.Control value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required disabled={editing?.isBuiltIn} /></Form.Group>
            <Form.Group><Form.Label>Category</Form.Label><Form.Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} required>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Form.Select></Form.Group>
            <Form.Group><Form.Label>Type</Form.Label><Form.Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} disabled={editing?.isBuiltIn}>{TYPES.map((ty) => <option key={ty}>{ty}</option>)}</Form.Select></Form.Group>
            <Form.Group><Form.Label>Description</Form.Label><Form.Control as="textarea" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Form.Group>
            {form.type === "SELECT" && <Form.Group><Form.Label>Options (comma-separated)</Form.Label><Form.Control value={form.optionsText} onChange={(e) => setForm({ ...form, optionsText: e.target.value })} /></Form.Group>}
            <div className="row g-2">
              <div className="col-md-3"><Form.Control placeholder="Min length" value={form.minLength} onChange={(e) => setForm({ ...form, minLength: e.target.value })} /></div>
              <div className="col-md-3"><Form.Control placeholder="Max length" value={form.maxLength} onChange={(e) => setForm({ ...form, maxLength: e.target.value })} /></div>
              <div className="col-md-6"><Form.Control placeholder="Regex" value={form.regex} onChange={(e) => setForm({ ...form, regex: e.target.value })} /></div>
              <div className="col-md-3"><Form.Control placeholder="Min value" value={form.minValue} onChange={(e) => setForm({ ...form, minValue: e.target.value })} /></div>
              <div className="col-md-3"><Form.Control placeholder="Max value" value={form.maxValue} onChange={(e) => setForm({ ...form, maxValue: e.target.value })} /></div>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShow(false)}>{t("cancel")}</Button>
            <Button type="submit" style={{ background: "#0f766e", borderColor: "#0f766e" }}>{t("save")}</Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  );
}
