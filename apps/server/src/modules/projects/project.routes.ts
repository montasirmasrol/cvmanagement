import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";

const router = Router();

const projectSchema = z.object({
  name: z.string().min(1),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  tags: z.array(z.string()).default([]),
  version: z.number().int().optional(),
});

router.get(
  "/tags/suggest",
  requireAuth,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || "").trim();
    const tags = await prisma.tag.findMany({
      where: q ? { name: { contains: q, mode: "insensitive" } } : {},
      orderBy: { name: "asc" },
      take: 30,
    });
    res.json(tags.map((t) => t.name));
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const projects = await prisma.project.findMany({
      where: { userId: req.user!.id },
      include: { tags: { include: { tag: true } } },
      orderBy: { updatedAt: "desc" },
    });
    res.json(projects);
  })
);

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = projectSchema.parse(req.body);
    const project = await prisma.project.create({
      data: {
        userId: req.user!.id,
        name: input.name,
        startDate: input.startDate ? new Date(input.startDate) : null,
        endDate: input.endDate ? new Date(input.endDate) : null,
        description: input.description,
        tags: { create: await tagConnections(input.tags) },
      },
      include: { tags: { include: { tag: true } } },
    });
    res.status(201).json(project);
  })
);

router.patch(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = projectSchema.partial().parse(req.body);
    const current = await prisma.project.findUnique({ where: { id: String(req.params.id) } });
    if (!current) throw new AppError(404, "Project not found.");
    if (current.userId !== req.user!.id && !req.user!.roles.includes("ADMIN")) throw new AppError(403, "Not your project.");
    if (input.version !== undefined && input.version !== current.version) throw new AppError(409, "Version conflict. Reload project.");

    const project = await prisma.$transaction(async (tx) => {
      if (input.tags) await tx.projectTag.deleteMany({ where: { projectId: current.id } });
      const tagCreates = input.tags ? await tagConnections(input.tags) : undefined;
      return tx.project.update({
        where: { id: current.id },
        data: {
          name: input.name,
          startDate: input.startDate ? new Date(input.startDate) : undefined,
          endDate: input.endDate ? new Date(input.endDate) : undefined,
          description: input.description,
          version: { increment: 1 },
          ...(tagCreates ? { tags: { create: tagCreates } } : {}),
        },
        include: { tags: { include: { tag: true } } },
      });
    });
    res.json(project);
  })
);

router.delete(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const current = await prisma.project.findUnique({ where: { id: String(req.params.id) } });
    if (!current) throw new AppError(404, "Project not found.");
    if (current.userId !== req.user!.id && !req.user!.roles.includes("ADMIN")) throw new AppError(403, "Not your project.");
    await prisma.project.delete({ where: { id: current.id } });
    res.json({ ok: true });
  })
);

async function tagConnections(tags: string[]) {
  const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  const rows = await Promise.all(clean.map((name) => prisma.tag.upsert({ where: { name }, update: {}, create: { name } })));
  return rows.map((tag) => ({ tagId: tag.id }));
}

export default router;
