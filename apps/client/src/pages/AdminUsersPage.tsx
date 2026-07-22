import { useEffect, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { api, getErrorMessage } from "../api/client";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";

const ROLES = ["CANDIDATE", "RECRUITER", "ADMIN"] as const;

export function AdminUsersPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [role, setRole] = useState<string>("CANDIDATE");

  async function load() {
    const res = await api.get("/admin/users");
    setRows(res.data);
  }

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err)));
  }, []);

  const selectedOne = selected.length === 1 ? selected[0] : null;

  async function block(blocked: boolean) {
    if (!selected.length) return;
    await Promise.all(selected.map((id) => api.patch(`/admin/users/${id}/${blocked ? "block" : "unblock"}`)));
    await load();
  }

  async function assignRole() {
    if (!selectedOne) return;
    await api.post(`/admin/users/${selectedOne}/roles`, { role });
    await load();
  }

  async function removeRole() {
    if (!selectedOne) return;
    await api.delete(`/admin/users/${selectedOne}/roles/${role}`);
    await load();
  }

  async function deleteSelected() {
    if (!selected.length || !confirm("Permanently delete selected users?")) return;
    await Promise.all(selected.map((id) => api.delete(`/admin/users/${id}`)));
    setSelected([]);
    await load();
  }

  return (
    <>
      <PageHeader title="User administration" subtitle="Block/unblock accounts and assign roles. Admins may remove their own Administrator role." />
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="table-toolbar">
        <Button size="sm" variant="outline-danger" disabled={!selected.length} onClick={() => block(true)}>Block</Button>
        <Button size="sm" variant="outline-success" disabled={!selected.length} onClick={() => block(false)}>Unblock</Button>
        <Form.Select size="sm" style={{ width: 160 }} value={role} onChange={(e) => setRole(e.target.value)}>
          {ROLES.map((r) => <option key={r}>{r}</option>)}
        </Form.Select>
        <Button size="sm" disabled={!selectedOne} onClick={assignRole}>Assign role</Button>
        <Button size="sm" variant="outline-secondary" disabled={!selectedOne} onClick={removeRole}>Remove role</Button>
        <Button size="sm" variant="danger" disabled={!selected.length} onClick={deleteSelected}>Delete</Button>
        <span className="text-muted small ms-auto">Selected: {selected.length}</span>
      </div>
      <DataTable
        rows={rows}
        selectedIds={selected}
        onSelectionChange={setSelected}
        columns={[
          { key: "name", header: "Name", render: (u) => u.displayName || "—" },
          { key: "email", header: "Email", render: (u) => u.email },
          { key: "roles", header: "Roles", render: (u) => (u.roles || []).map((r: any) => r.role.name).join(", ") },
          { key: "blocked", header: "Blocked", render: (u) => (u.isBlocked ? "Yes" : "No") },
          { key: "cvs", header: "CVs", render: (u) => u._count?.cvs ?? 0 },
        ]}
      />
    </>
  );
}
