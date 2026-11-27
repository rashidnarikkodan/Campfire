import type { Server as SocketIOServer, Socket } from "socket.io";
import type { ChatService } from "../services/ChatService.js";
import { withSocketErrorHandler } from "../utils/socketHandler.js";

export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  public register(io: SocketIOServer, socket: Socket): void {
    socket.on(
      "chat:send",
      withSocketErrorHandler(socket, "chat:error", (data: unknown) => this.chatService.sendMessage(io, socket, data))
    );
  }
}
