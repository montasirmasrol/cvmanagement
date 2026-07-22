import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { attachUser } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import passport from "passport";
import { configurePassport } from "./modules/auth/oauth.js";

import authRoutes from "./modules/auth/auth.routes.js";
import attributeRoutes from "./modules/attributes/attribute.routes.js";
import profileRoutes from "./modules/profiles/profile.routes.js";
import projectRoutes from "./modules/projects/project.routes.js";
import positionRoutes from "./modules/positions/position.routes.js";
import cvRoutes from "./modules/cvs/cv.routes.js";
import discussionRoutes from "./modules/discussions/discussion.routes.js";
import likeRoutes from "./modules/likes/like.routes.js";
import searchRoutes from "./modules/search/search.routes.js";
import statsRoutes from "./modules/statistics/statistics.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";

configurePassport();

const app = express();

app.use(helmet());
app.use(morgan("dev"));
app.use(express.json({ limit: "3mb" }));
app.use(cookieParser());
app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
  })
);
app.use(passport.initialize());
app.use(attachUser);

app.get("/api/health", (_req, res) =>
  res.json({
    status: "ok",
    cloudinaryConfigured: Boolean(env.cloudinaryCloudName && env.cloudinaryUploadPreset),
  })
);

app.get("/api/config/public", (_req, res) => {
  res.json({
    cloudinaryCloudName: env.cloudinaryCloudName || null,
    cloudinaryUploadPreset: env.cloudinaryUploadPreset || null,
    skipEmailVerification: env.skipEmailVerification,
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/attributes", attributeRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/positions", positionRoutes);
app.use("/api/cvs", cvRoutes);
app.use("/api", discussionRoutes);
app.use("/api", likeRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/statistics", statsRoutes);
app.use("/api/admin", adminRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
