import { Router } from "express";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";

const router = Router();
router.use(requireAuth, requireRole("ADMIN"));

router.get(
  "/users",
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      include: { roles: { include: { role: true } }, _count: { select: { cvs: true, projects: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    res.json(users);
  })
);

router.patch(
  "/users/:id/block",
  asyncHandler(async (req, res) => {
    const user = await prisma.user.update({ where: { id: String(req.params.id) }, data: { isBlocked: true } });
    res.json(user);
  })
);

router.patch(
  "/users/:id/unblock",
  asyncHandler(async (req, res) => {
    const user = await prisma.user.update({ where: { id: String(req.params.id) }, data: { isBlocked: false } });
    res.json(user);
  })
);

router.post(
  "/users/:id/roles",
  asyncHandler(async (req, res) => {
    const input = z.object({ role: z.nativeEnum(RoleName) }).parse(req.body);
    const role = await prisma.role.findUnique({ where: { name: input.role } });
    if (!role) throw new AppError(404, "Role not found.");
    const userRole = await prisma.userRole.upsert({
      where: { userId_roleId: { userId: String(req.params.id), roleId: role.id } },
      update: {},
      create: { userId: String(req.params.id), roleId: role.id },
    });
    res.status(201).json(userRole);
  })
);

router.delete(
  "/users/:id/roles/:role",
  asyncHandler(async (req, res) => {
    const roleName = String(req.params.role) as RoleName;
    const role = await prisma.role.findUnique({ where: { name: roleName } });
    if (!role) throw new AppError(404, "Role not found.");
    await prisma.userRole.deleteMany({ where: { userId: String(req.params.id), roleId: role.id } });
    res.json({ ok: true });
  })
);

router.delete(
  "/users/:id",
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === req.user!.id) throw new AppError(400, "You cannot delete your own account from admin tools.");
    await prisma.user.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  })
);

export default router;
