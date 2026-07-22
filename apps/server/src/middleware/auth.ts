import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { RoleName } from "@prisma/client";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/AppError.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        roles: RoleName[];
        isBlocked: boolean;
      };
    }
  }
}

export function signToken(userId: string) {
  return jwt.sign({ userId }, env.jwtSecret, { expiresIn: "7d" });
}

export function setAuthCookie(res: Response, token: string) {
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: env.cookieSecure ? "none" : "lax",
    secure: env.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export async function attachUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : undefined;
    const token = req.cookies?.token || bearer;
    if (!token) return next();

    const payload = jwt.verify(token, env.jwtSecret) as { userId: string };
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { roles: { include: { role: true } } },
    });

    if (!user) return next();

    req.user = {
      id: user.id,
      email: user.email,
      roles: user.roles.map((r) => r.role.name),
      isBlocked: user.isBlocked,
    };
    return next();
  } catch {
    return next();
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new AppError(401, "You must be signed in."));
  if (req.user.isBlocked) return next(new AppError(403, "Your account is blocked."));
  return next();
}

export function requireRole(...roles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError(401, "You must be signed in."));
    if (req.user.roles.includes("ADMIN")) return next();
    const allowed = roles.some((role) => req.user!.roles.includes(role));
    if (!allowed) return next(new AppError(403, "You do not have permission for this action."));
    return next();
  };
}

export function isAdmin(req: Request) {
  return !!req.user?.roles.includes("ADMIN");
}

export function isRecruiterLike(req: Request) {
  return !!req.user?.roles.some((role) => role === "RECRUITER" || role === "ADMIN");
}
