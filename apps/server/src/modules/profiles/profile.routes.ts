import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, isAdmin } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";
import { validateAttributeConstraints } from "../../utils/validators.js";
import { syncUserBadges } from "../badges/badge.service.js";

const router = Router();

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await loadProfile(req.user!.id);
    const badges = await syncUserBadges(req.user!.id);
    res.json({ ...user, badges });
  })
);

router.get(
  "/user/:userId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const targetId = String(req.params.userId);
    const isOwner = targetId === req.user!.id;
    if (!isOwner && !isAdmin(req)) {
      // recruiters get public-ish view of published CV data only via CV pages;
      // limited public profile for discussion links
      const user = await prisma.user.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          displayName: true,
          email: true,
          createdAt: true,
          badges: { include: { badge: true } },
        },
      });
      if (!user) throw new AppError(404, "User not found.");
      return res.json({ ...user, limited: true });
    }
    const user = await loadProfile(targetId);
    const badges = await syncUserBadges(targetId);
    res.json({ ...user, badges, limited: false });
  })
);

router.get(
  "/me/badges.svg",
  requireAuth,
  asyncHandler(async (req, res) => {
    const badges = await syncUserBadges(req.user!.id);
    const width = Math.max(320, badges.length * 110 + 40);
    const height = 140;
    const cards = badges
      .map((ub, i) => {
        const x = 20 + i * 110;
        return `<g transform="translate(${x},20)">
  <rect width="100" height="100" rx="12" fill="#0f766e" opacity="0.15"/>
  <circle cx="50" cy="36" r="18" fill="#0f766e"/>
  <text x="50" y="42" text-anchor="middle" fill="#fff" font-size="14" font-family="Arial">${escapeXml(ub.badge.icon.slice(0, 2))}</text>
  <text x="50" y="72" text-anchor="middle" fill="#0f172a" font-size="11" font-family="Arial">${escapeXml(ub.badge.name)}</text>
  <text x="50" y="90" text-anchor="middle" fill="#64748b" font-size="9" font-family="Arial">${escapeXml(ub.badge.description.slice(0, 18))}</text>
</g>`;
      })
      .join("\n");

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#f8fafc"/>
  <text x="20" y="16" fill="#0f172a" font-size="12" font-family="Arial" font-weight="bold">Achievements</text>
  ${cards || `<text x="20" y="70" fill="#64748b" font-size="12" font-family="Arial">No badges yet</text>`}
</svg>`;
    res.setHeader("Content-Type", "image/svg+xml");
    res.setHeader("Content-Disposition", 'attachment; filename="badges.svg"');
    res.send(svg);
  })
);

router.patch(
  "/me/preferences",
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = z.object({ preferredLanguage: z.string().optional(), preferredTheme: z.string().optional() }).parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        preferredLanguage: input.preferredLanguage,
        preferredTheme: input.preferredTheme,
      },
    });
    res.json(user);
  })
);

router.put(
  "/me/attributes/:attributeId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const targetUserId = req.body.targetUserId && isAdmin(req) ? String(req.body.targetUserId) : req.user!.id;
    const input = z.object({ version: z.number().int().optional() }).passthrough().parse(req.body);
    const attribute = await prisma.attribute.findUnique({ where: { id: String(req.params.attributeId) } });
    if (!attribute) throw new AppError(404, "Attribute not found.");

    const typed = validateAttributeConstraints(attribute, input);
    const existing = await prisma.userAttributeValue.findUnique({
      where: { userId_attributeId: { userId: targetUserId, attributeId: attribute.id } },
    });

    if (existing) {
      if (input.version !== undefined && input.version !== existing.version) {
        throw new AppError(409, "Version conflict. Reload profile data.");
      }
      const result = await prisma.userAttributeValue.update({
        where: { id: existing.id },
        data: { ...typed, version: { increment: 1 } },
        include: { attribute: { include: { category: true, options: true } } },
      });
      await prisma.attributeUsage.create({ data: { userId: req.user!.id, attributeId: attribute.id } });
      return res.json(result);
    }

    const result = await prisma.userAttributeValue.create({
      data: { userId: targetUserId, attributeId: attribute.id, ...typed },
      include: { attribute: { include: { category: true, options: true } } },
    });
    await prisma.attributeUsage.create({ data: { userId: req.user!.id, attributeId: attribute.id } });
    res.status(201).json(result);
  })
);

router.post(
  "/me/attributes/batch",
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = z
      .object({
        values: z.array(z.object({ attributeId: z.string().uuid(), version: z.number().int().optional() }).passthrough()),
        profileVersion: z.number().int().optional(),
      })
      .parse(req.body);

    const profile = await prisma.profile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) throw new AppError(404, "Profile not found.");
    if (input.profileVersion !== undefined && input.profileVersion !== profile.version) {
      throw new AppError(409, "Profile version conflict. Reload the page.");
    }

    const saved: any[] = [];
    for (const item of input.values) {
      const attribute = await prisma.attribute.findUnique({ where: { id: item.attributeId } });
      if (!attribute) continue;
      const typed = validateAttributeConstraints(attribute, item);
      const existing = await prisma.userAttributeValue.findUnique({
        where: { userId_attributeId: { userId: req.user!.id, attributeId: attribute.id } },
      });
      if (existing && item.version !== undefined && item.version !== existing.version) {
        throw new AppError(409, `Version conflict for ${attribute.name}.`);
      }
      const row = existing
        ? await prisma.userAttributeValue.update({ where: { id: existing.id }, data: { ...typed, version: { increment: 1 } } })
        : await prisma.userAttributeValue.create({ data: { userId: req.user!.id, attributeId: attribute.id, ...typed } });
      saved.push(row);
    }

    await prisma.profile.update({ where: { id: profile.id }, data: { version: { increment: 1 } } });
    const fresh = await loadProfile(req.user!.id);
    res.json({ saved, profile: fresh.profile, attributeValues: fresh.attributeValues });
  })
);

router.delete(
  "/me/attributes/:attributeId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const attribute = await prisma.attribute.findUnique({ where: { id: String(req.params.attributeId) } });
    if (attribute?.isBuiltIn) throw new AppError(400, "Built-in attributes cannot be removed from profile.");
    await prisma.userAttributeValue.deleteMany({ where: { userId: req.user!.id, attributeId: String(req.params.attributeId) } });
    res.json({ ok: true });
  })
);

async function loadProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      profile: true,
      roles: { include: { role: true } },
      attributeValues: {
        include: { attribute: { include: { category: true, options: true } } },
        orderBy: { updatedAt: "desc" },
      },
      projects: { include: { tags: { include: { tag: true } } }, orderBy: { updatedAt: "desc" } },
      cvs: { include: { position: true, likes: true }, orderBy: { updatedAt: "desc" } },
    },
  });
  if (!user) throw new AppError(404, "User not found.");
  return user;
}

function escapeXml(s: string) {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
}

export default router;
