import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError.js";
import { Logger } from "../utils/Logger.js";

export class ErrorMiddleware {
  public static handle(err: unknown, req: Request, res: Response, _next: NextFunction): void {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.code,
        message: err.message,
      });
      return;
    }

    Logger.error("Unhandled HTTP error", {
      path: req.path,
      method: req.method,
      error: err instanceof Error ? err.message : String(err),
    });

    res.status(500).json({
      error: "INTERNAL_ERROR",
      message: "Internal server error",
    });
  }
}
