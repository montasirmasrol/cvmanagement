import { Router } from "express";
import { AttributeType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";

const router = Router();

const attributeSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().min(2),
  description: z.string().optional().nullable(),
  type: z.nativeEnum(AttributeType),
  options: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  minLength: z.number().int().optional().nullable(),
  maxLength: z.number().int().optional().nullable(),
  regex: z.string().optional().nullable(),
  minValue: z.number().optional().nullable(),
  maxValue: z.number().optional().nullable(),
});

router.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const categories = await prisma.attributeCategory.findMany({ orderBy: { name: "asc" } });
    res.json(categories);
  })
);

router.post(
  "/categories",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const input = z.object({ name: z.string().min(2), description: z.string().optional() }).parse(req.body);
    const category = await prisma.attributeCategory.create({ data: input });
    res.status(201).json(category);
  })
);

router.get(
  "/recent",
  requireAuth,
  asyncHandler(async (req, res) => {
    const usage = await prisma.attributeUsage.findMany({
      where: { userId: req.user!.id },
      orderBy: { usedAt: "desc" },
      take: 20,
      distinct: ["attributeId"],
    });
    const ids = usage.map((u) => u.attributeId);
    if (!ids.length) {
      const fallback = await prisma.attribute.findMany({
        take: 10,
        orderBy: { updatedAt: "desc" },
        include: { category: true, options: true },
      });
      return res.json(fallback);
    }
    const attributes = await prisma.attribute.findMany({
      where: { id: { in: ids } },
      include: { category: true, options: true },
    });
    const order = new Map(ids.map((id, i) => [id, i]));
    attributes.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
    res.json(attributes);
  })
);

router.post(
  "/:id/use",
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.attributeUsage.create({
      data: { userId: req.user!.id, attributeId: String(req.params.id) },
    });
    res.json({ ok: true });
  })
);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const prefix = String(req.query.prefix || "");
    const categoryId = String(req.query.categoryId || "");
    const q = String(req.query.q || "");

    const attributes = await prisma.attribute.findMany({
      where: {
        ...(prefix ? { name: { startsWith: prefix, mode: "insensitive" } } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(categoryId ? { categoryId } : {}),
      },
      include: { category: true, options: { orderBy: { sortOrder: "asc" } } },
      orderBy: { name: "asc" },
      take: 100,
    });
    res.json(attributes);
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const attribute = await prisma.attribute.findUnique({
      where: { id: String(req.params.id) },
      include: { category: true, options: { orderBy: { sortOrder: "asc" } } },
    });
    if (!attribute) throw new AppError(404, "Attribute not found.");
    res.json(attribute);
  })
);

router.post(
  "/",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const input = attributeSchema.parse(req.body);
    const attribute = await prisma.attribute.create({
      data: {
        categoryId: input.categoryId,
        name: input.name,
        description: input.description,
        type: input.type,
        minLength: input.minLength ?? null,
        maxLength: input.maxLength ?? null,
        regex: input.regex ?? null,
        minValue: input.minValue as any,
        maxValue: input.maxValue as any,
        options:
          input.type === "SELECT" && input.options?.length
            ? { create: input.options.map((o, i) => ({ ...o, sortOrder: i })) }
            : undefined,
      },
      include: { category: true, options: true },
    });
    res.status(201).json(attribute);
  })
);

router.patch(
  "/:id",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const input = attributeSchema.partial().extend({ version: z.number().int().optional() }).parse(req.body);
    const current = await prisma.attribute.findUnique({ where: { id: String(req.params.id) } });
    if (!current) throw new AppError(404, "Attribute not found.");
    if (current.isBuiltIn && (input.name || input.type)) {
      // allow description/validators updates, block rename/type change for built-ins
      if (input.name && input.name !== current.name) throw new AppError(400, "Built-in attributes cannot be renamed.");
      if (input.type && input.type !== current.type) throw new AppError(400, "Built-in attribute type cannot change.");
    }
    if (input.version !== undefined && input.version !== current.version) {
      throw new AppError(409, "Version conflict. Reload this attribute.");
    }

    const attribute = await prisma.$transaction(async (tx) => {
      if (input.options) {
        await tx.attributeOption.deleteMany({ where: { attributeId: String(req.params.id) } });
      }
      return tx.attribute.update({
        where: { id: String(req.params.id) },
        data: {
          categoryId: input.categoryId,
          name: input.name,
          description: input.description,
          type: input.type,
          minLength: input.minLength,
          maxLength: input.maxLength,
          regex: input.regex,
          minValue: input.minValue as any,
          maxValue: input.maxValue as any,
          version: { increment: 1 },
          ...(input.options
            ? { options: { create: input.options.map((o, i) => ({ ...o, sortOrder: i })) } }
            : {}),
        },
        include: { category: true, options: true },
      });
    });

    res.json(attribute);
  })
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const attribute = await prisma.attribute.findUnique({ where: { id: String(req.params.id) } });
    if (!attribute) throw new AppError(404, "Attribute not found.");
    if (attribute.isBuiltIn) throw new AppError(400, "Built-in attributes cannot be deleted.");
    await prisma.attribute.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  })
);

export default router;
