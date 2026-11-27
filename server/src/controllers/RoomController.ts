import type { Server as SocketIOServer, Socket } from "socket.io";
import type { RoomService } from "../services/RoomService.js";
import { withSocketErrorHandler } from "../utils/socketHandler.js";

export class RoomController {
  constructor(private readonly roomService: RoomService) {}

  public register(io: SocketIOServer, socket: Socket): void {
    socket.on(
      "room:join",
      withSocketErrorHandler(socket, "room:error", (data?: { roomId?: unknown; displayName?: unknown; sessionId?: unknown; isPrivate?: unknown }) =>
        this.roomService.handleJoinRequest(io, socket, data)
      )
    );

    socket.on(
      "room:leave",
      withSocketErrorHandler(socket, "room:error", () => this.roomService.leaveRoom(io, socket, true))
    );

    socket.on(
      "room:update-name",
      withSocketErrorHandler(socket, "room:error", (data: { displayName?: unknown }) =>
        this.roomService.updateName(io, socket, data)
      )
    );

    socket.on(
      "voice:speaking",
      withSocketErrorHandler(socket, "room:error", (data: { roomId?: unknown; isSpeaking?: unknown }) =>
        this.roomService.setVoiceSpeaking(socket, data)
      )
    );

    socket.on(
      "campfire:stoke",
      withSocketErrorHandler(socket, "room:error", () => this.roomService.stokeFire(io, socket))
    );

    socket.on(
      "chat:typing",
      withSocketErrorHandler(socket, "room:error", (data: { isTyping?: unknown }) =>
        this.roomService.broadcastTyping(socket, data)
      )
    );
  }
}
