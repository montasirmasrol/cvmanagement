import { useEffect, useState } from "react";
import { Form, Badge, Button } from "react-bootstrap";
import { api } from "../api/client";

export function TagInput({
  value,
  onChange,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
}) {
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await api.get("/projects/tags/suggest", { params: { q: input } });
        setSuggestions(res.data.filter((s: string) => !value.includes(s)));
      } catch {
        setSuggestions([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [input, value]);

  function add(tag: string) {
    const clean = tag.trim().toLowerCase();
    if (!clean || value.includes(clean)) return;
    onChange([...value, clean]);
    setInput("");
  }

  return (
    <div>
      <div className="d-flex flex-wrap gap-1 mb-2">
        {value.map((tag) => (
          <Badge key={tag} bg="secondary" className="d-inline-flex align-items-center gap-1">
            {tag}
            <button type="button" className="btn-close btn-close-white" style={{ fontSize: 8 }} aria-label="Remove" onClick={() => onChange(value.filter((t) => t !== tag))} />
          </Badge>
        ))}
      </div>
      <div className="d-flex gap-2">
        <Form.Control
          value={input}
          placeholder="Add technology tag…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(input);
            }
          }}
          list="tag-suggestions"
        />
        <Button variant="outline-secondary" onClick={() => add(input)}>
          Add
        </Button>
      </div>
      <datalist id="tag-suggestions">
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
