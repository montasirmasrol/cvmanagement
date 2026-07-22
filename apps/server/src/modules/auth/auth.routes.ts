import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import passport from "passport";
import { oauthConfigured } from "./oauth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";
import { requireAuth, setAuthCookie, signToken } from "../../middleware/auth.js";
import { sendVerificationEmail } from "../../utils/email.js";

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  displayName: z.string().min(1).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw new AppError(409, "Email is already registered.");

    const candidateRole = await prisma.role.findUnique({ where: { name: "CANDIDATE" } });
    if (!candidateRole) throw new AppError(500, "Roles are not seeded. Run pnpm db:seed.");

    const passwordHash = await bcrypt.hash(input.password, 12);
    const emailVerifyToken = crypto.randomBytes(32).toString("hex");
    const emailVerified = env.skipEmailVerification;

    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        displayName: input.displayName || input.email.split("@")[0],
        emailVerified,
        emailVerifyToken: emailVerified ? null : emailVerifyToken,
        emailVerifyExpires: emailVerified ? null : new Date(Date.now() + 24 * 60 * 60 * 1000),
        roles: { create: { roleId: candidateRole.id } },
        profile: { create: {} },
      },
      include: { roles: { include: { role: true } } },
    });

    if (!emailVerified) {
      await sendVerificationEmail(user.email, emailVerifyToken);
      return res.status(201).json({
        requiresVerification: true,
        message: "Account created. Check your email to verify before signing in.",
        email: user.email,
      });
    }

    const token = signToken(user.id);
    setAuthCookie(res, token);
    res.status(201).json(toPublicUser(user));
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      include: { roles: { include: { role: true } } },
    });
    if (!user || !user.passwordHash) throw new AppError(401, "Invalid email or password.");
    if (user.isBlocked) throw new AppError(403, "This account is blocked.");
    if (!user.emailVerified && !env.skipEmailVerification) {
      throw new AppError(403, "Please verify your email before signing in.");
    }

    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) throw new AppError(401, "Invalid email or password.");

    setAuthCookie(res, signToken(user.id));
    res.json(toPublicUser(user));
  })
);

router.post(
  "/verify-email",
  asyncHandler(async (req, res) => {
    const { token } = z.object({ token: z.string().min(10) }).parse(req.body);
    const user = await prisma.user.findFirst({
      where: { emailVerifyToken: token, emailVerifyExpires: { gt: new Date() } },
      include: { roles: { include: { role: true } } },
    });
    if (!user) throw new AppError(400, "Invalid or expired verification token.");

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerifyToken: null, emailVerifyExpires: null },
      include: { roles: { include: { role: true } } },
    });

    setAuthCookie(res, signToken(updated.id));
    res.json(toPublicUser(updated));
  })
);

router.post(
  "/resend-verification",
  asyncHandler(async (req, res) => {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new AppError(404, "User not found.");
    if (user.emailVerified) return res.json({ ok: true, message: "Already verified." });

    const emailVerifyToken = crypto.randomBytes(32).toString("hex");
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerifyToken,
        emailVerifyExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    await sendVerificationEmail(user.email, emailVerifyToken);
    res.json({ ok: true, message: "Verification email sent." });
  })
);

router.post("/logout", (_req, res) => {
  res.clearCookie("token", { httpOnly: true, sameSite: "lax", secure: env.cookieSecure });
  res.json({ ok: true });
});

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { roles: { include: { role: true } } },
    });
    if (!user) throw new AppError(404, "User not found.");
    res.json(toPublicUser(user));
  })
);

router.get("/oauth-status", (_req, res) => {
  res.json({ google: oauthConfigured.google, github: oauthConfigured.github });
});

router.get("/google", (req, res, next) => {
  if (!oauthConfigured.google) return res.status(501).json({ message: "Google OAuth is not configured. Add credentials in .env." });
  return passport.authenticate("google", { scope: ["profile", "email"], session: false })(req, res, next);
});

router.get("/google/callback", (req, res, next) => {
  if (!oauthConfigured.google) return res.status(501).json({ message: "Google OAuth is not configured." });
  return passport.authenticate("google", { session: false }, (error: unknown, user: any) => {
    if (error || !user) return next(error || new AppError(401, "Google login failed."));
    setAuthCookie(res, signToken(user.id));
    return res.redirect(env.clientUrl);
  })(req, res, next);
});

router.get("/github", (req, res, next) => {
  if (!oauthConfigured.github) return res.status(501).json({ message: "GitHub OAuth is not configured. Add credentials in .env." });
  return passport.authenticate("github", { scope: ["user:email"], session: false })(req, res, next);
});

router.get("/github/callback", (req, res, next) => {
  if (!oauthConfigured.github) return res.status(501).json({ message: "GitHub OAuth is not configured." });
  return passport.authenticate("github", { session: false }, (error: unknown, user: any) => {
    if (error || !user) return next(error || new AppError(401, "GitHub login failed."));
    setAuthCookie(res, signToken(user.id));
    return res.redirect(env.clientUrl);
  })(req, res, next);
});

function toPublicUser(user: any) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    preferredLanguage: user.preferredLanguage,
    preferredTheme: user.preferredTheme,
    isBlocked: user.isBlocked,
    emailVerified: user.emailVerified,
    roles: user.roles.map((r: any) => r.role.name as RoleName),
  };
}

export default router;
