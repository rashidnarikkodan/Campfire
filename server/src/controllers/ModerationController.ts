import type { Server as SocketIOServer, Socket } from "socket.io";
import type { ModerationService } from "../services/ModerationService.js";
import { withSocketErrorHandler } from "../utils/socketHandler.js";

export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  public register(io: SocketIOServer, socket: Socket): void {
    socket.on(
      "mod:report",
      withSocketErrorHandler(socket, "mod:error", (data: { targetSocketId?: unknown }) =>
        this.moderationService.reportPeer(io, socket, data)
      )
    );
    socket.on("disconnect", () => this.moderationService.clearSocketReports(socket.id));
  }
}
