import type React from "react";
import { Table } from "react-bootstrap";

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
};

export function DataTable<T extends { id: string } = any>({
  rows,
  columns,
  selectedIds,
  onSelectionChange,
  onActivate,
}: {
  rows: T[];
  columns: Column<T>[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  onActivate?: (row: T) => void;
}) {
  function toggle(id: string) {
    onSelectionChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  }

  function toggleAll() {
    onSelectionChange(selectedIds.length === rows.length ? [] : rows.map((r) => r.id));
  }

  return (
    <div className="table-responsive surface-card p-0">
      <Table hover className="data-table mb-0 align-middle">
        <thead>
          <tr>
            <th style={{ width: 44 }}>
              <input type="checkbox" checked={rows.length > 0 && selectedIds.length === rows.length} onChange={toggleAll} aria-label="Select all" />
            </th>
            {columns.map((c) => (
              <th key={c.key}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={selectedIds.includes(row.id) ? "selected" : undefined}
              onClick={() => toggle(row.id)}
              onDoubleClick={() => onActivate?.(row)}
              style={{ cursor: "pointer" }}
            >
              <td>
                <input type="checkbox" checked={selectedIds.includes(row.id)} onChange={() => toggle(row.id)} onClick={(e) => e.stopPropagation()} />
              </td>
              {columns.map((c) => (
                <td key={c.key}>{c.render(row)}</td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={columns.length + 1} className="text-center text-muted py-4">
                —
              </td>
            </tr>
          )}
        </tbody>
      </Table>
    </div>
  );
}
