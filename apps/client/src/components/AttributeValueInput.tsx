import { useEffect, useState } from "react";
import { Form, Image } from "react-bootstrap";

type Attribute = {
  id: string;
  name: string;
  type: string;
  options?: { label: string; value: string }[];
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  regex?: string | null;
};

type Value = {
  valueString?: string | null;
  valueText?: string | null;
  valueNumber?: number | string | null;
  valueDate?: string | null;
  valueDateEnd?: string | null;
  valueBoolean?: boolean | null;
  valueImageUrl?: string | null;
};

function dateInput(v?: string | null) {
  if (!v) return "";
  return String(v).slice(0, 10);
}

async function uploadToCloudinary(file: File): Promise<string> {
  const cloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const preset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
  if (!cloud || !preset) throw new Error("Cloudinary is not configured. Paste an image URL instead.");
  const body = new FormData();
  body.append("file", file);
  body.append("upload_preset", preset);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body });
  if (!res.ok) throw new Error("Cloudinary upload failed.");
  const data = await res.json();
  return data.secure_url as string;
}

export function AttributeValueInput({
  attribute,
  value,
  onChange,
  readOnly,
}: {
  attribute: Attribute;
  value: Value;
  onChange: (next: Value) => void;
  readOnly?: boolean;
}) {
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setError(""), [attribute.id]);

  if (readOnly) {
    return <div className={!display(attribute.type, value) ? "missing-value" : undefined}>{display(attribute.type, value) || "(empty)"}</div>;
  }

  if (attribute.type === "STRING") {
    return (
      <Form.Control
        value={value.valueString || ""}
        maxLength={attribute.maxLength || undefined}
        onChange={(e) => onChange({ ...value, valueString: e.target.value })}
      />
    );
  }

  if (attribute.type === "TEXT") {
    return (
      <Form.Control
        as="textarea"
        rows={4}
        value={value.valueText || ""}
        maxLength={attribute.maxLength || undefined}
        placeholder="Markdown supported"
        onChange={(e) => onChange({ ...value, valueText: e.target.value })}
      />
    );
  }

  if (attribute.type === "NUMERIC") {
    return (
      <Form.Control
        type="number"
        value={value.valueNumber ?? ""}
        min={attribute.minValue ?? undefined}
        max={attribute.maxValue ?? undefined}
        onChange={(e) => onChange({ ...value, valueNumber: e.target.value === "" ? null : Number(e.target.value) })}
      />
    );
  }

  if (attribute.type === "BOOLEAN") {
    return (
      <Form.Check
        type="checkbox"
        checked={!!value.valueBoolean}
        label={attribute.name}
        onChange={(e) => onChange({ ...value, valueBoolean: e.target.checked })}
      />
    );
  }

  if (attribute.type === "SELECT") {
    return (
      <Form.Select value={value.valueString || ""} onChange={(e) => onChange({ ...value, valueString: e.target.value })}>
        <option value="">Select…</option>
        {(attribute.options || []).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Form.Select>
    );
  }

  if (attribute.type === "DATE") {
    return <Form.Control type="date" value={dateInput(value.valueDate)} onChange={(e) => onChange({ ...value, valueDate: e.target.value || null })} />;
  }

  if (attribute.type === "PERIOD") {
    return (
      <div className="d-flex gap-2">
        <Form.Control type="date" value={dateInput(value.valueDate)} onChange={(e) => onChange({ ...value, valueDate: e.target.value || null })} />
        <Form.Control type="date" value={dateInput(value.valueDateEnd)} onChange={(e) => onChange({ ...value, valueDateEnd: e.target.value || null })} />
      </div>
    );
  }

  if (attribute.type === "IMAGE") {
    return (
      <div>
        <div
          className={`dropzone ${drag ? "active" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setDrag(false);
            const file = e.dataTransfer.files?.[0];
            if (!file) return;
            try {
              setUploading(true);
              const url = await uploadToCloudinary(file);
              onChange({ ...value, valueImageUrl: url });
            } catch (err: any) {
              setError(err.message || "Upload failed");
            } finally {
              setUploading(false);
            }
          }}
        >
          {uploading ? "Uploading…" : "Drag & drop image (Cloudinary) or paste URL below"}
        </div>
        <Form.Control
          className="mt-2"
          placeholder="https://…"
          value={value.valueImageUrl || ""}
          onChange={(e) => onChange({ ...value, valueImageUrl: e.target.value })}
        />
        {value.valueImageUrl && <Image src={value.valueImageUrl} alt="" rounded className="mt-2" style={{ maxHeight: 96 }} />}
        {error && <div className="text-danger small mt-1">{error}</div>}
      </div>
    );
  }

  return null;
}

export function display(type: string, value?: Value | null) {
  if (!value) return "";
  if (type === "STRING" || type === "SELECT") return value.valueString || "";
  if (type === "TEXT") return value.valueText || "";
  if (type === "IMAGE") return value.valueImageUrl || "";
  if (type === "NUMERIC") return value.valueNumber != null ? String(value.valueNumber) : "";
  if (type === "DATE") return value.valueDate ? String(value.valueDate).slice(0, 10) : "";
  if (type === "PERIOD") {
    const a = value.valueDate ? String(value.valueDate).slice(0, 10) : "?";
    const b = value.valueDateEnd ? String(value.valueDateEnd).slice(0, 10) : "?";
    return `${a} – ${b}`;
  }
  if (type === "BOOLEAN") return value.valueBoolean ? "Yes" : "No";
  return "";
}
