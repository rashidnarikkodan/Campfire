import type { Server as SocketIOServer, Socket } from "socket.io";
import { REPORT_COOLDOWN_MS, REPORT_THRESHOLD } from "../config/constants.js";
import type { RateLimitService } from "./RateLimitService.js";
import type { RoomService } from "./RoomService.js";

export class ModerationService {
  private readonly reportScores = new Map<string, Set<string>>();
  private readonly cooldowns = new Map<string, number>();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly roomService: RoomService,
    private readonly rateLimitService: RateLimitService
  ) {
    this.cleanupInterval = setInterval(() => this.pruneExpiredCooldowns(), 10 * 60 * 1000);
    if (this.cleanupInterval.unref) this.cleanupInterval.unref();
  }

  public getClientKeys(socket: Socket): string[] {
    const keys: string[] = [];
    const sessionFromMap = this.roomService.getSocketSession(socket.id);
    if (sessionFromMap) keys.push(`session:${sessionFromMap}`);

    const sessionId = socket.handshake.auth?.sessionId;
    if (typeof sessionId === "string" && sessionId.trim().length > 0) {
      keys.push(`session:${sessionId.trim()}`);
    }
    const ip = socket.handshake.address;
    if (typeof ip === "string" && ip.length > 0) keys.push(`ip:${ip}`);

    keys.push(`socket:${socket.id}`);
    return keys;
  }

  public getJoinCooldownRemaining(socket: Socket): number {
    const now = Date.now();
    let maxRemaining = 0;

    for (const key of this.getClientKeys(socket)) {
      const expiry = this.cooldowns.get(key);
      if (!expiry) continue;
      const remaining = expiry - now;
      if (remaining > 0) {
        maxRemaining = Math.max(maxRemaining, remaining);
      } else {
        this.cooldowns.delete(key);
      }
    }
    return maxRemaining;
  }

  public reportPeer(io: SocketIOServer, socket: Socket, data: { targetSocketId?: unknown }): void {
    if (!this.rateLimitService.checkSocketLimit(socket.id, "mod:report", { maxEvents: 2, windowMs: 10000 })) return;
    const targetSocketId = typeof data?.targetSocketId === "string" ? data.targetSocketId : undefined;
    if (!targetSocketId || targetSocketId === socket.id) return;

    const reporterRoom = this.roomService.getSocketRoom(socket.id);
    const targetRoom = this.roomService.getSocketRoom(targetSocketId);
    if (!reporterRoom || !targetRoom || reporterRoom !== targetRoom) return;

    const targetSocket = io.sockets.sockets.get(targetSocketId);
    if (!targetSocket) return;

    const reporterSession = this.getClientKeys(socket)[0];
    const reporters = this.reportScores.get(targetSocketId) ?? new Set<string>();
    reporters.add(reporterSession);
    this.reportScores.set(targetSocketId, reporters);

    console.log(`[mod] ${socket.id} reported ${targetSocketId} (score: ${reporters.size}/${REPORT_THRESHOLD})`);

    if (reporters.size >= REPORT_THRESHOLD) {
      io.to(targetSocketId).emit("mod:kicked", { reason: "You were removed by the community." });
      const expiry = Date.now() + REPORT_COOLDOWN_MS;
      for (const key of this.getClientKeys(targetSocket)) {
        this.cooldowns.set(key, expiry);
      }
      this.reportScores.delete(targetSocket.id);
      targetSocket.disconnect(true);
    }
  }

  public clearSocketReports(socketId: string): void {
    this.reportScores.delete(socketId);
  }

  private pruneExpiredCooldowns(): void {
    const now = Date.now();
    for (const [key, expiry] of this.cooldowns.entries()) {
      if (now >= expiry) this.cooldowns.delete(key);
    }
  }

  public reset(): void {
    this.reportScores.clear();
    this.cooldowns.clear();
  }

  public dispose(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }
}
