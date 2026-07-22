import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { isRecruiterLike } from "../../middleware/auth.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || "").trim();
    if (!q) return res.json({ positions: [], cvs: [], tags: [], users: [] });

    // Use parameterized ILIKE / full-text — no SELECT * loops
    const positions = await prisma.$queryRawUnsafe<any[]>(
      `SELECT p.id, p.title, p."shortDescription", p.company, p.level, p."updatedAt",
              (SELECT COUNT(*)::int FROM "CV" c WHERE c."positionId" = p.id) AS "cvCount"
       FROM "Position" p
       WHERE to_tsvector('english', coalesce(p.title,'') || ' ' || coalesce(p."shortDescription",'') || ' ' || coalesce(p.company,''))
             @@ plainto_tsquery('english', $1)
          OR p.title ILIKE '%' || $1 || '%'
          OR p.company ILIKE '%' || $1 || '%'
       ORDER BY p."updatedAt" DESC
       LIMIT 20`,
      q
    );

    const tags = await prisma.tag.findMany({
      where: { name: { contains: q, mode: "insensitive" } },
      take: 20,
    });

    const cvs =
      req.user && isRecruiterLike(req)
        ? await prisma.cV.findMany({
            where: {
              status: "PUBLISHED",
              OR: [
                { candidate: { displayName: { contains: q, mode: "insensitive" } } },
                { position: { title: { contains: q, mode: "insensitive" } } },
                {
                  values: {
                    some: {
                      OR: [
                        { valueString: { contains: q, mode: "insensitive" } },
                        { valueText: { contains: q, mode: "insensitive" } },
                      ],
                    },
                  },
                },
              ],
            },
            include: {
              candidate: { select: { id: true, displayName: true, email: true } },
              position: { select: { id: true, title: true } },
              likes: true,
            },
            take: 20,
          })
        : [];

    const users =
      req.user && isRecruiterLike(req)
        ? await prisma.user.findMany({
            where: {
              OR: [
                { displayName: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
              ],
            },
            select: { id: true, displayName: true, email: true },
            take: 10,
          })
        : [];

    res.json({
      positions: positions.map((p) => ({
        id: p.id,
        title: p.title,
        shortDescription: p.shortDescription,
        company: p.company,
        level: p.level,
        updatedAt: p.updatedAt,
        _count: { cvs: Number(p.cvCount) },
      })),
      cvs,
      tags,
      users,
    });
  })
);

export default router;
