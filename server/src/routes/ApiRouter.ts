import { Router } from "express";
import type { HealthController } from "../controllers/HealthController.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export class ApiRouter {
  public readonly router: Router;

  constructor(private readonly healthController: HealthController) {
    this.router = Router();
    this.registerRoutes();
  }

  private registerRoutes(): void {
    this.router.get("/", asyncHandler(this.healthController.getRoot));
    this.router.get("/health", asyncHandler(this.healthController.getHealth));
    this.router.get("/api/stats", asyncHandler(this.healthController.getStats));
    this.router.get("/api/metrics", asyncHandler(this.healthController.getMetrics));
  }
}
