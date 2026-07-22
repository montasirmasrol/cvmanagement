import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError.js";

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  const appError = error instanceof AppError ? error : null;
  const statusCode = appError?.statusCode || 500;
  const message = appError?.message || "Something went wrong.";

  // Always log the full error for easier debugging (includes stack if available)
  try {
    if (error instanceof Error) {
      console.error('Error:', error.message);
      console.error(error.stack);
    } else {
      console.error('Error (non-Error):', error);
    }
  } catch (e) {
    // swallow logging errors
    console.error('Failed to log error', e);
  }

  res.status(statusCode).json({ message });
}
