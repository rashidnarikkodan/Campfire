import { randomUUID } from "crypto";
import type { Server as SocketIOServer, Socket } from "socket.io";
import { MAX_MESSAGE_LENGTH, MAX_PAYLOAD_BYTES } from "../config/constants.js";
import { AppError } from "../utils/AppError.js";
import type { MetricsService } from "./MetricsService.js";
import type { RateLimitService } from "./RateLimitService.js";
import type { RoomService } from "./RoomService.js";

export class ChatService {
  constructor(
    private readonly roomService: RoomService,
    private readonly rateLimitService: RateLimitService,
    private readonly metricsService: MetricsService
  ) {}

  public static sanitizeText(input: string): string {
    return input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim();
  }

  public sendMessage(io: SocketIOServer, socket: Socket, data: unknown): void {
    const payloadString = JSON.stringify(data ?? {});
    if (payloadString.length > MAX_PAYLOAD_BYTES) {
      throw new AppError("Message payload exceeds size limit.", 413, "PAYLOAD_TOO_LARGE", "chat:error");
    }

    if (!this.rateLimitService.checkSocketLimit(socket.id, "chat:send:burst", { maxEvents: 3, windowMs: 2000 })) {
      throw new AppError(
        "You are sending messages too quickly. Please pause by the fire.",
        429,
        "RATE_LIMITED",
        "chat:error"
      );
    }

    if (!this.rateLimitService.checkSocketLimit(socket.id, "chat:send:sustained", { maxEvents: 15, windowMs: 30000 })) {
      throw new AppError("Message rate limit exceeded. Please wait a moment.", 429, "RATE_LIMITED", "chat:error");
    }

    const payload = data as { roomId?: unknown; text?: unknown };
    const roomId = typeof payload?.roomId === "string" ? payload.roomId.trim() : undefined;
    const rawText = typeof payload?.text === "string" ? payload.text : undefined;

    if (!roomId || !rawText) {
      throw new AppError("Message text and roomId are required.", 400, "INVALID_PAYLOAD", "chat:error");
    }

    const userRoomId = this.roomService.getSocketRoom(socket.id);
    const sessionId = this.roomService.getSocketSession(socket.id);
    if (!userRoomId || userRoomId !== roomId || !sessionId) {
      throw new AppError(
        "You must be a member of this Campfire to send messages.",
        403,
        "NOT_IN_ROOM",
        "chat:error"
      );
    }

    const room = this.roomService.getRoom(roomId);
    if (!room) {
      throw new AppError("Campfire not found.", 404, "ROOM_NOT_FOUND", "chat:error");
    }

    const peer = room.peers.get(sessionId);
    if (!peer || peer.presenceState === "DISCONNECTED") {
      throw new AppError("Participant session is not active in this room.", 403, "NOT_IN_ROOM", "chat:error");
    }

    const sanitized = ChatService.sanitizeText(rawText);
    if (!sanitized) {
      throw new AppError("Message cannot be empty.", 400, "EMPTY_MESSAGE", "chat:error");
    }

    const fullMessage = this.roomService.addRoomMessage(roomId, {
      id: randomUUID(),
      senderId: socket.id,
      sessionId,
      senderName: peer.displayName,
      text: sanitized.slice(0, MAX_MESSAGE_LENGTH),
      timestamp: Date.now(),
      isSystem: false,
    });

    if (!fullMessage) return;

    io.to(roomId).emit("chat:message", fullMessage);
    this.metricsService.increment("messagesSentTotal");
  }
}
