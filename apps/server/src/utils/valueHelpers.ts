import { AttributeType } from "@prisma/client";

type AnyValue = Record<string, unknown>;

export function emptyTypedValue(): {
  valueString: string | null;
  valueText: string | null;
  valueNumber: number | null;
  valueDate: Date | null;
  valueDateEnd: Date | null;
  valueBoolean: boolean | null;
  valueImageUrl: string | null;
} {
  return {
    valueString: null,
    valueText: null,
    valueNumber: null,
    valueDate: null,
    valueDateEnd: null,
    valueBoolean: null,
    valueImageUrl: null,
  };
}

export function normalizeAttributeValue(type: AttributeType, input: AnyValue) {
  const value = emptyTypedValue();

  if (type === "STRING" || type === "SELECT") value.valueString = stringOrNull(input.valueString ?? input.value);
  if (type === "TEXT") value.valueText = stringOrNull(input.valueText ?? input.value);
  if (type === "IMAGE") value.valueImageUrl = stringOrNull(input.valueImageUrl ?? input.value);
  if (type === "NUMERIC") value.valueNumber = numberOrNull(input.valueNumber ?? input.value);
  if (type === "DATE") value.valueDate = dateOrNull(input.valueDate ?? input.value);
  if (type === "PERIOD") {
    value.valueDate = dateOrNull(input.valueDate ?? input.startDate);
    value.valueDateEnd = dateOrNull(input.valueDateEnd ?? input.endDate);
  }
  if (type === "BOOLEAN") value.valueBoolean = Boolean(input.valueBoolean ?? input.value ?? false);

  return value;
}

export function isFilled(type: AttributeType, value: AnyValue | null | undefined) {
  if (!value) return false;
  if (type === "STRING" || type === "SELECT") return !!String(value.valueString || "").trim();
  if (type === "TEXT") return !!String(value.valueText || "").trim();
  if (type === "IMAGE") return !!String(value.valueImageUrl || "").trim();
  if (type === "NUMERIC") return value.valueNumber !== null && value.valueNumber !== undefined;
  if (type === "DATE") return !!value.valueDate;
  if (type === "PERIOD") return !!value.valueDate && !!value.valueDateEnd;
  if (type === "BOOLEAN") return value.valueBoolean === true || value.valueBoolean === false;
  return false;
}

export function comparableValue(value: AnyValue | null | undefined) {
  if (!value) return null;
  if (value.valueNumber !== null && value.valueNumber !== undefined) return Number(value.valueNumber);
  if (value.valueBoolean !== null && value.valueBoolean !== undefined) return Boolean(value.valueBoolean);
  if (value.valueDate) return new Date(String(value.valueDate)).getTime();
  if (value.valueString !== null && value.valueString !== undefined) return String(value.valueString);
  if (value.valueText !== null && value.valueText !== undefined) return String(value.valueText);
  return null;
}

function stringOrNull(value: unknown) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}

function numberOrNull(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function dateOrNull(value: unknown) {
  if (!value) return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}
