import { Router } from "express";
import { AccessOperator, PositionAccessType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRole, isRecruiterLike } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";
import { canCandidateAccessPosition } from "./access.js";

const router = Router();

const positionSchema = z.object({
  title: z.string().min(2),
  shortDescription: z.string().min(2),
  company: z.string().optional().nullable(),
  level: z.string().optional().nullable(),
  accessType: z.nativeEnum(PositionAccessType).default("PUBLIC"),
  maxProjects: z.number().int().min(0).default(3),
  attributes: z.array(z.object({ attributeId: z.string().uuid(), required: z.boolean().default(true), sortOrder: z.number().int().default(0) })).default([]),
  accessRules: z.array(z.object({
    attributeId: z.string().uuid(),
    operator: z.nativeEnum(AccessOperator),
    valueString: z.string().optional().nullable(),
    valueNumber: z.number().optional().nullable(),
    valueBoolean: z.boolean().optional().nullable(),
    valueDate: z.string().optional().nullable(),
  })).default([]),
  projectTags: z.array(z.string()).default([]),
  version: z.number().int().optional(),
});

router.get(
  "/latest",
  asyncHandler(async (_req, res) => {
    const positions = await prisma.position.findMany({ orderBy: { updatedAt: "desc" }, take: 5, include: countIncludes() });
    res.json(positions);
  })
);

router.get(
  "/popular",
  asyncHandler(async (_req, res) => {
    const positions = await prisma.position.findMany({ include: countIncludes(), take: 50 });
    positions.sort((a: any, b: any) => b._count.cvs - a._count.cvs);
    res.json(positions.slice(0, 5));
  })
);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || "");
    const positions = await prisma.position.findMany({
      where: q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { shortDescription: { contains: q, mode: "insensitive" } }, { company: { contains: q, mode: "insensitive" } }] } : {},
      include: { ...countIncludes(), projectTags: { include: { tag: true } }, attributes: { include: { attribute: true } } },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });

    if (req.user && req.user.roles.includes("CANDIDATE") && !isRecruiterLike(req)) {
      const withAccess: any[] = [];
      for (const p of positions) {
        withAccess.push({ ...p, accessible: await canCandidateAccessPosition(req.user.id, p.id) });
      }
      return res.json(withAccess);
    }

    res.json(positions.map((p) => ({ ...p, accessible: true })));
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const position = await prisma.position.findUnique({
      where: { id: String(req.params.id) },
      include: {
        attributes: { include: { attribute: { include: { options: true, category: true } } }, orderBy: { sortOrder: "asc" } },
        accessRules: { include: { attribute: true } },
        projectTags: { include: { tag: true } },
        discussions: { include: { author: true }, orderBy: { createdAt: "asc" } },
        _count: { select: { cvs: true } },
      },
    });
    if (!position) throw new AppError(404, "Position not found.");
    const accessible = req.user?.roles.includes("CANDIDATE") ? await canCandidateAccessPosition(req.user.id, position.id) : true;
    res.json({ ...position, accessible });
  })
);

router.post(
  "/",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const input = positionSchema.parse(req.body);
    const position = await prisma.$transaction(async (tx) => {
      const tagIds = await ensureTags(input.projectTags);
      return tx.position.create({
        data: {
          title: input.title,
          shortDescription: input.shortDescription,
          company: input.company,
          level: input.level,
          accessType: input.accessType,
          maxProjects: input.maxProjects,
          attributes: { create: input.attributes },
          accessRules: { create: input.accessRules.map((r) => ({ ...r, valueDate: r.valueDate ? new Date(r.valueDate) : null, valueNumber: r.valueNumber as any })) },
          projectTags: { create: tagIds.map((tagId) => ({ tagId })) },
        },
        include: fullPositionInclude(),
      });
    });
    res.status(201).json(position);
  })
);

router.post(
  "/:id/duplicate",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.position.findUnique({ where: { id: String(req.params.id) }, include: fullPositionInclude() });
    if (!existing) throw new AppError(404, "Position not found.");
    const copy = await prisma.position.create({
      data: {
        title: `${existing.title} Copy`,
        shortDescription: existing.shortDescription,
        company: existing.company,
        level: existing.level,
        accessType: existing.accessType,
        maxProjects: existing.maxProjects,
        attributes: { create: existing.attributes.map((a: any) => ({ attributeId: a.attributeId, required: a.required, sortOrder: a.sortOrder })) },
        accessRules: { create: existing.accessRules.map((r: any) => ({ attributeId: r.attributeId, operator: r.operator, valueString: r.valueString, valueNumber: r.valueNumber, valueBoolean: r.valueBoolean, valueDate: r.valueDate })) },
        projectTags: { create: existing.projectTags.map((pt: any) => ({ tagId: pt.tagId })) },
      },
      include: fullPositionInclude(),
    });
    res.status(201).json(copy);
  })
);

router.patch(
  "/:id",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const input = positionSchema.partial().parse(req.body);
    const current = await prisma.position.findUnique({ where: { id: String(req.params.id) } });
    if (!current) throw new AppError(404, "Position not found.");
    if (input.version !== undefined && input.version !== current.version) throw new AppError(409, "Version conflict. Reload position.");

    const position = await prisma.$transaction(async (tx) => {
      if (input.attributes) await tx.positionAttribute.deleteMany({ where: { positionId: current.id } });
      if (input.accessRules) await tx.positionAccessRule.deleteMany({ where: { positionId: current.id } });
      if (input.projectTags) await tx.positionProjectTag.deleteMany({ where: { positionId: current.id } });
      const tagIds = input.projectTags ? await ensureTags(input.projectTags) : [];
      return tx.position.update({
        where: { id: current.id },
        data: {
          title: input.title,
          shortDescription: input.shortDescription,
          company: input.company,
          level: input.level,
          accessType: input.accessType,
          maxProjects: input.maxProjects,
          version: { increment: 1 },
          ...(input.attributes ? { attributes: { create: input.attributes } } : {}),
          ...(input.accessRules ? { accessRules: { create: input.accessRules.map((r) => ({ ...r, valueDate: r.valueDate ? new Date(r.valueDate) : null, valueNumber: r.valueNumber as any })) } } : {}),
          ...(input.projectTags ? { projectTags: { create: tagIds.map((tagId) => ({ tagId })) } } : {}),
        },
        include: fullPositionInclude(),
      });
    });
    res.json(position);
  })
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    await prisma.position.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  })
);

router.get(
  "/:id/cvs",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const cvs = await prisma.cV.findMany({
      where: { positionId: String(req.params.id), status: "PUBLISHED" },
      include: { candidate: true, values: { include: { attribute: true } }, likes: true, position: true },
      orderBy: { publishedAt: "desc" },
    });
    res.json(cvs);
  })
);

router.get(
  "/:id/cvs/export",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const { exportPositionCvs } = await import("../cvs/cv.routes.js");
    const workbook = await exportPositionCvs(String(req.params.id));
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="position-${String(req.params.id).slice(0, 8)}-cvs.xlsx"`);
    await workbook.xlsx.write(res);
    res.end();
  })
);

async function ensureTags(tags: string[]) {
  const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  const rows = await Promise.all(clean.map((name) => prisma.tag.upsert({ where: { name }, update: {}, create: { name } })));
  return rows.map((r) => r.id);
}

function countIncludes() {
  return { _count: { select: { cvs: true, discussions: true } } } as const;
}

function fullPositionInclude() {
  return {
    attributes: { include: { attribute: { include: { options: true, category: true } } }, orderBy: { sortOrder: "asc" as const } },
    accessRules: { include: { attribute: true } },
    projectTags: { include: { tag: true } },
    _count: { select: { cvs: true } },
  };
}

export default router;
