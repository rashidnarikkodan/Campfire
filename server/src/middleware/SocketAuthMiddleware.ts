import type { Socket } from "socket.io";
import type { RateLimitService } from "../services/RateLimitService.js";
import { Logger } from "../utils/Logger.js";

export class SocketAuthMiddleware {
  constructor(private readonly rateLimitService: RateLimitService) {}

  public handle = (socket: Socket, next: (err?: Error) => void): void => {
    const forwarded = socket.handshake.headers["x-forwarded-for"] as string | undefined;
    const clientIp = forwarded?.split(",")[0]?.trim() || socket.handshake.address;

    if (!this.rateLimitService.checkIpLimit(clientIp, "connection", { maxEvents: 15, windowMs: 60000 })) {
      Logger.warn("WebSocket connection rejected: IP rate limit exceeded", {
        clientIp,
        socketId: socket.id,
      });
      next(new Error("Connection rate limit exceeded. Please try again later."));
      return;
    }

    if (!this.rateLimitService.registerIpConnection(clientIp)) {
      Logger.warn("WebSocket connection rejected: Max IP connections reached", {
        clientIp,
        socketId: socket.id,
      });
      next(new Error("Maximum active connections reached for this IP."));
      return;
    }

    socket.data.clientIp = clientIp;
    next();
  };
}
