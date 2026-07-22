import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";

const router = Router();

router.post(
  "/cvs/:id/like",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    const cv = await prisma.cV.findUnique({ where: { id: String(req.params.id) } });
    if (!cv || cv.status !== "PUBLISHED") throw new AppError(404, "Published CV not found.");
    const like = await prisma.cVLike.upsert({
      where: { cvId_recruiterId: { cvId: cv.id, recruiterId: req.user!.id } },
      update: {},
      create: { cvId: cv.id, recruiterId: req.user!.id },
    });
    res.status(201).json(like);
  })
);

router.delete(
  "/cvs/:id/like",
  requireAuth,
  requireRole("RECRUITER"),
  asyncHandler(async (req, res) => {
    await prisma.cVLike.deleteMany({ where: { cvId: String(req.params.id), recruiterId: req.user!.id } });
    res.json({ ok: true });
  })
);

export default router;
