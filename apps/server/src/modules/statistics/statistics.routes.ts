import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

const router = Router();

router.get(
  "/public",
  asyncHandler(async (_req, res) => {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [cvsLast24h, totalPositions, totalCandidates, totalRecruiters, totalSubmittedCvs] = await Promise.all([
      prisma.cV.count({ where: { createdAt: { gte: since } } }),
      prisma.position.count(),
      prisma.user.count({ where: { roles: { some: { role: { name: "CANDIDATE" } } } } }),
      prisma.user.count({ where: { roles: { some: { role: { name: "RECRUITER" } } } } }),
      prisma.cV.count({ where: { status: "PUBLISHED" } }),
    ]);

    res.json({ cvsLast24h, totalPositions, totalCandidates, totalRecruiters, totalSubmittedCvs });
  })
);

router.get(
  "/tags",
  asyncHandler(async (_req, res) => {
    const tags = await prisma.tag.findMany({
      include: {
        _count: { select: { projects: true, positions: true } },
      },
      orderBy: { name: "asc" },
      take: 80,
    });
    res.json(
      tags
        .map((t) => ({
          id: t.id,
          name: t.name,
          weight: t._count.projects + t._count.positions * 2,
        }))
        .filter((t) => t.weight > 0)
        .sort((a, b) => b.weight - a.weight)
    );
  })
);

export default router;
