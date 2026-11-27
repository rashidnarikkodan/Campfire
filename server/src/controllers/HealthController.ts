import type { Request, Response } from "express";
import type { MetricsService } from "../services/MetricsService.js";
import type { RoomService } from "../services/RoomService.js";

export class HealthController {
  constructor(
    private readonly roomService: RoomService,
    private readonly metricsService: MetricsService
  ) {}

  public getRoot = (_req: Request, res: Response): void => {
    res.json({
      name: "Campfire Server",
      status: "online",
      version: "1.0.0",
      stats: this.roomService.getStats(),
    });
  };

  public getHealth = (_req: Request, res: Response): void => {
    res.json({
      status: "ok",
      uptime: process.uptime(),
      ...this.roomService.getStats(),
    });
  };

  public getStats = (_req: Request, res: Response): void => {
    res.json(this.roomService.getStats());
  };

  public getMetrics = (_req: Request, res: Response): void => {
    const stats = this.roomService.getStats();
    res.json(this.metricsService.getSnapshot(stats.activeRooms, stats.activePeers));
  };
}
