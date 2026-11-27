import type { Server as SocketIOServer, Socket } from "socket.io";
import { AppError } from "../utils/AppError.js";
import type { RateLimitService } from "./RateLimitService.js";
import type { RoomService } from "./RoomService.js";

export interface SignalPayload {
  targetSocketId?: unknown;
  sdp?: unknown;
  candidate?: unknown;
}

const VALID_SDP_TYPES = new Set(["offer", "answer", "pranswer", "rollback"]);
const MAX_SDP_LENGTH = 10000;
const MAX_ICE_CANDIDATE_LENGTH = 1000;

export class SignalService {
  constructor(
    private readonly roomService: RoomService,
    private readonly rateLimitService: RateLimitService
  ) {}

  private canSignal(socket: Socket, targetSocketId: unknown): targetSocketId is string {
    if (typeof targetSocketId !== "string" || !targetSocketId || targetSocketId === socket.id) return false;

    const senderSession = this.roomService.getSocketSession(socket.id);
    const targetSession = this.roomService.getSocketSession(targetSocketId);
    if (!senderSession || !targetSession) return false;

    const senderRoom = this.roomService.getSocketRoom(socket.id);
    const targetRoom = this.roomService.getSocketRoom(targetSocketId);
    return Boolean(senderRoom && targetRoom && senderRoom === targetRoom);
  }

  private isValidSdp(sdp: unknown): sdp is { type: string; sdp: string } {
    if (!sdp || typeof sdp !== "object") return false;
    const s = sdp as { type?: unknown; sdp?: unknown };
    return (
      typeof s.type === "string" &&
      VALID_SDP_TYPES.has(s.type) &&
      typeof s.sdp === "string" &&
      s.sdp.length > 0 &&
      s.sdp.length <= MAX_SDP_LENGTH
    );
  }

  private isValidIceCandidate(candidate: unknown): boolean {
    if (!candidate || typeof candidate !== "object") return false;
    const c = candidate as { candidate?: unknown; sdpMid?: unknown; sdpMLineIndex?: unknown };
    if (typeof c.candidate !== "string" || c.candidate.length > MAX_ICE_CANDIDATE_LENGTH) return false;
    if (c.sdpMid !== undefined && c.sdpMid !== null && typeof c.sdpMid !== "string") return false;
    if (c.sdpMLineIndex !== undefined && c.sdpMLineIndex !== null && typeof c.sdpMLineIndex !== "number") return false;
    return true;
  }

  public forwardSdp(
    io: SocketIOServer,
    socket: Socket,
    event: "signal:offer" | "signal:answer",
    payload: SignalPayload
  ): void {
    if (!this.rateLimitService.checkSocketLimit(socket.id, event, { maxEvents: 20, windowMs: 2000 })) {
      throw new AppError("Signaling rate limit exceeded.", 429, "RATE_LIMITED", "signal:error");
    }
    const { targetSocketId, sdp } = payload || {};
    if (!this.canSignal(socket, targetSocketId) || !this.isValidSdp(sdp)) {
      throw new AppError("Invalid target or SDP payload.", 403, "UNAUTHORIZED_SIGNAL", "signal:error");
    }

    io.to(targetSocketId).emit(event, { fromSocketId: socket.id, sdp });
  }

  public forwardIceCandidate(io: SocketIOServer, socket: Socket, payload: SignalPayload): void {
    if (!this.rateLimitService.checkSocketLimit(socket.id, "signal:ice-candidate", { maxEvents: 60, windowMs: 2000 })) {
      throw new AppError("ICE candidate rate limit exceeded.", 429, "RATE_LIMITED", "signal:error");
    }
    const { targetSocketId, candidate } = payload || {};
    if (!this.canSignal(socket, targetSocketId) || !this.isValidIceCandidate(candidate)) {
      throw new AppError("Invalid target or candidate payload.", 403, "UNAUTHORIZED_SIGNAL", "signal:error");
    }

    io.to(targetSocketId).emit("signal:ice-candidate", { fromSocketId: socket.id, candidate });
  }
}
