import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";
import { emitDiscussionPost } from "../../realtime/socket.js";

const router = Router();

router.get(
  "/positions/:positionId/discussions",
  asyncHandler(async (req, res) => {
    const posts = await prisma.discussionPost.findMany({
      where: { positionId: String(req.params.positionId) },
      include: {
        author: { select: { id: true, displayName: true, email: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    res.json(posts);
  })
);

router.post(
  "/positions/:positionId/discussions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = z.object({ content: z.string().min(1) }).parse(req.body);
    const position = await prisma.position.findUnique({ where: { id: String(req.params.positionId) } });
    if (!position) throw new AppError(404, "Position not found.");
    const post = await prisma.discussionPost.create({
      data: { positionId: position.id, authorId: req.user!.id, content: input.content },
      include: {
        author: { select: { id: true, displayName: true, email: true } },
      },
    });
    emitDiscussionPost(position.id, post);
    res.status(201).json(post);
  })
);

export default router;
