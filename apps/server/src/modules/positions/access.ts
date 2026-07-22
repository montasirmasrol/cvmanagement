import { AccessOperator, PositionAccessType } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { comparableValue } from "../../utils/valueHelpers.js";

export async function canCandidateAccessPosition(candidateId: string, positionId: string) {
  const position = await prisma.position.findUnique({
    where: { id: positionId },
    include: { accessRules: true },
  });
  if (!position) return false;
  if (position.accessType === PositionAccessType.PUBLIC || position.accessRules.length === 0) return true;

  const attributeIds = position.accessRules.map((r) => r.attributeId);
  const values = await prisma.userAttributeValue.findMany({
    where: { userId: candidateId, attributeId: { in: attributeIds } },
  });
  const valueByAttribute = new Map(values.map((v) => [v.attributeId, v]));

  return position.accessRules.every((rule) => {
    const candidateValue = comparableValue(valueByAttribute.get(rule.attributeId) as any);
    const ruleValue = rule.valueNumber !== null && rule.valueNumber !== undefined
      ? Number(rule.valueNumber)
      : rule.valueBoolean !== null && rule.valueBoolean !== undefined
        ? rule.valueBoolean
        : rule.valueDate
          ? new Date(rule.valueDate).getTime()
          : rule.valueString;
    return compare(candidateValue, rule.operator, ruleValue);
  });
}

function compare(left: any, operator: AccessOperator, right: any) {
  if (operator === "CHECKED") return left === true;
  if (operator === "NOT_CHECKED") return left !== true;
  if (left === null || left === undefined) return false;
  if (operator === "EQUALS") return String(left) === String(right);
  if (operator === "NOT_EQUALS") return String(left) !== String(right);
  if (operator === "CONTAINS") return String(left).toLowerCase().includes(String(right || "").toLowerCase());
  if (operator === "IN") return String(right || "").split(",").map((x) => x.trim()).includes(String(left));
  if (operator === "GREATER_THAN") return Number(left) > Number(right);
  if (operator === "GREATER_THAN_OR_EQUAL") return Number(left) >= Number(right);
  if (operator === "LESS_THAN") return Number(left) < Number(right);
  if (operator === "LESS_THAN_OR_EQUAL") return Number(left) <= Number(right);
  return false;
}
