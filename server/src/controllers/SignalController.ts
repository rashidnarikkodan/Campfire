import type { Server as SocketIOServer, Socket } from "socket.io";
import type { SignalPayload, SignalService } from "../services/SignalService.js";
import { withSocketErrorHandler } from "../utils/socketHandler.js";

export class SignalController {
  constructor(private readonly signalService: SignalService) {}

  public register(io: SocketIOServer, socket: Socket): void {
    socket.on(
      "signal:offer",
      withSocketErrorHandler(socket, "signal:error", (payload: SignalPayload) =>
        this.signalService.forwardSdp(io, socket, "signal:offer", payload)
      )
    );
    socket.on(
      "signal:answer",
      withSocketErrorHandler(socket, "signal:error", (payload: SignalPayload) =>
        this.signalService.forwardSdp(io, socket, "signal:answer", payload)
      )
    );
    socket.on(
      "signal:ice-candidate",
      withSocketErrorHandler(socket, "signal:error", (payload: SignalPayload) =>
        this.signalService.forwardIceCandidate(io, socket, payload)
      )
    );
  }
}
