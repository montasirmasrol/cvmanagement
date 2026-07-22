import { prisma } from "../../config/prisma.js";

const BADGE_DEFS = [
  { code: "PROJECTS_3", name: "Project Starter", description: "Added 3 projects", icon: "folder", threshold: 3 },
  { code: "PROJECTS_10", name: "Project Pro", description: "Added 10 projects", icon: "folders", threshold: 10 },
  { code: "CVS_1", name: "First CV", description: "Created your first CV", icon: "file", threshold: 1 },
  { code: "CVS_5", name: "CV Collector", description: "Created 5 CVs", icon: "files", threshold: 5 },
  { code: "LIKES_5", name: "Rising Talent", description: "Received 5 likes", icon: "heart", threshold: 5 },
  { code: "LIKES_25", name: "Fan Favorite", description: "Received 25 likes", icon: "star", threshold: 25 },
];

export async function ensureBadgesSeeded() {
  for (const b of BADGE_DEFS) {
    await prisma.badge.upsert({
      where: { code: b.code },
      update: { name: b.name, description: b.description, icon: b.icon, threshold: b.threshold },
      create: b,
    });
  }
}

export async function syncUserBadges(userId: string) {
  await ensureBadgesSeeded();

  const [projectCount, cvCount, likeCount] = await Promise.all([
    prisma.project.count({ where: { userId } }),
    prisma.cV.count({ where: { candidateId: userId } }),
    prisma.cVLike.count({ where: { cv: { candidateId: userId } } }),
  ]);

  const badges = await prisma.badge.findMany();
  const earned: string[] = [];

  for (const badge of badges) {
    let ok = false;
    if (badge.code.startsWith("PROJECTS_")) ok = projectCount >= badge.threshold;
    if (badge.code.startsWith("CVS_")) ok = cvCount >= badge.threshold;
    if (badge.code.startsWith("LIKES_")) ok = likeCount >= badge.threshold;
    if (!ok) continue;

    await prisma.userBadge.upsert({
      where: { userId_badgeId: { userId, badgeId: badge.id } },
      update: {},
      create: { userId, badgeId: badge.id },
    });
    earned.push(badge.code);
  }

  return prisma.userBadge.findMany({
    where: { userId },
    include: { badge: true },
    orderBy: { earnedAt: "asc" },
  });
}
