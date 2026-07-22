import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as GitHubStrategy } from "passport-github2";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";

export const oauthConfigured = {
  google: Boolean(env.googleClientId && env.googleClientSecret),
  github: Boolean(env.githubClientId && env.githubClientSecret),
};

export function configurePassport() {
  if (oauthConfigured.google) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: env.googleClientId,
          clientSecret: env.googleClientSecret,
          callbackURL: env.googleCallbackUrl,
        },
        async (_accessToken, _refreshToken, profile, done) => {
          try {
            const email = profile.emails?.[0]?.value;
            if (!email) return done(new Error("Google profile has no email."));
            const user = await findOrCreateOAuthUser(email, profile.displayName || email);
            done(null, user);
          } catch (error) {
            done(error as Error);
          }
        }
      )
    );
  }

  if (oauthConfigured.github) {
    passport.use(
      new GitHubStrategy(
        {
          clientID: env.githubClientId,
          clientSecret: env.githubClientSecret,
          callbackURL: env.githubCallbackUrl,
          scope: ["user:email"],
        },
        async (_accessToken: string, _refreshToken: string, profile: any, done: any) => {
          try {
            const email = profile.emails?.[0]?.value || `${profile.username}@github.local`;
            const user = await findOrCreateOAuthUser(email, profile.displayName || profile.username || email);
            done(null, user);
          } catch (error) {
            done(error);
          }
        }
      )
    );
  }
}

async function findOrCreateOAuthUser(email: string, displayName: string) {
  const existing = await prisma.user.findUnique({ where: { email }, include: { roles: { include: { role: true } } } });
  if (existing) {
    if (!existing.emailVerified) {
      return prisma.user.update({
        where: { id: existing.id },
        data: { emailVerified: true, emailVerifyToken: null, emailVerifyExpires: null },
        include: { roles: { include: { role: true } } },
      });
    }
    return existing;
  }
  const candidateRole = await prisma.role.findUnique({ where: { name: "CANDIDATE" } });
  if (!candidateRole) throw new Error("Roles are not seeded.");
  return prisma.user.create({
    data: {
      email,
      displayName,
      emailVerified: true,
      roles: { create: { roleId: candidateRole.id } },
      profile: { create: {} },
    },
    include: { roles: { include: { role: true } } },
  });
}
