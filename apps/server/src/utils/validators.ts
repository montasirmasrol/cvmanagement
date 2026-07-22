import type { Attribute, AttributeType } from "@prisma/client";
import { AppError } from "./AppError.js";
import { isFilled, normalizeAttributeValue } from "./valueHelpers.js";

type AnyValue = Record<string, unknown>;

export function validateAttributeConstraints(attribute: Attribute, raw: AnyValue) {
  const typed = normalizeAttributeValue(attribute.type, raw);
  const text =
    attribute.type === "TEXT"
      ? String(typed.valueText || "")
      : attribute.type === "STRING" || attribute.type === "SELECT"
        ? String(typed.valueString || "")
        : "";

  if ((attribute.type === "STRING" || attribute.type === "TEXT") && text) {
    if (attribute.minLength != null && text.length < attribute.minLength) {
      throw new AppError(400, `${attribute.name}: minimum length is ${attribute.minLength}.`);
    }
    if (attribute.maxLength != null && text.length > attribute.maxLength) {
      throw new AppError(400, `${attribute.name}: maximum length is ${attribute.maxLength}.`);
    }
    if (attribute.regex) {
      try {
        const re = new RegExp(attribute.regex);
        if (!re.test(text)) throw new AppError(400, `${attribute.name}: value does not match required pattern.`);
      } catch (e) {
        if (e instanceof AppError) throw e;
        throw new AppError(400, `${attribute.name}: invalid regex configured on attribute.`);
      }
    }
  }

  if (attribute.type === "NUMERIC" && typed.valueNumber != null) {
    const n = Number(typed.valueNumber);
    if (attribute.minValue != null && n < Number(attribute.minValue)) {
      throw new AppError(400, `${attribute.name}: minimum value is ${attribute.minValue}.`);
    }
    if (attribute.maxValue != null && n > Number(attribute.maxValue)) {
      throw new AppError(400, `${attribute.name}: maximum value is ${attribute.maxValue}.`);
    }
  }

  return typed;
}

export function assertFilledIfRequired(type: AttributeType, value: AnyValue | null | undefined, name: string) {
  if (!isFilled(type, value)) throw new AppError(400, `Required field is missing: ${name}`);
}
