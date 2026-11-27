import express, { type Express } from "express";
import { createServer, type Server as HttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import cors from "cors";

import { ServerConfig, type ServerConfigOptions } from "./config/ServerConfig.js";
import { ChatService } from "./services/ChatService.js";
import { MetricsService } from "./services/MetricsService.js";
import { ModerationService } from "./services/ModerationService.js";
import { RateLimitService } from "./services/RateLimitService.js";
import { RoomService } from "./services/RoomService.js";
import { SessionService } from "./services/SessionService.js";
import { SignalService } from "./services/SignalService.js";
import { ChatController } from "./controllers/ChatController.js";
import { HealthController } from "./controllers/HealthController.js";
import { ModerationController } from "./controllers/ModerationController.js";
import { RoomController } from "./controllers/RoomController.js";
import { SignalController } from "./controllers/SignalController.js";
import { ErrorMiddleware } from "./middleware/ErrorMiddleware.js";
import { SocketAuthMiddleware } from "./middleware/SocketAuthMiddleware.js";
import { ApiRouter } from "./routes/ApiRouter.js";
import { Logger } from "./utils/Logger.js";

export class CampfireServer {
  public readonly config: ServerConfig;
  public readonly app: Express;
  public readonly httpServer: HttpServer;
  public readonly io: SocketIOServer;

  public readonly metricsService = new MetricsService();
  public readonly rateLimitService = new RateLimitService();
  public readonly sessionService = new SessionService();
  public readonly roomService: RoomService;
  public readonly moderationService: ModerationService;
  public readonly chatService: ChatService;
  public readonly signalService: SignalService;

  private readonly healthController: HealthController;
  private readonly roomController: RoomController;
  private readonly chatController: ChatController;
  private readonly signalController: SignalController;
  private readonly moderationController: ModerationController;

  constructor(options: ServerConfigOptions = {}) {
    this.config = new ServerConfig(options);

    this.roomService = new RoomService(this.metricsService, this.sessionService, this.rateLimitService);
    this.moderationService = new ModerationService(this.roomService, this.rateLimitService);
    this.roomService.setCooldownChecker((socket) => this.moderationService.getJoinCooldownRemaining(socket));
    this.chatService = new ChatService(this.roomService, this.rateLimitService, this.metricsService);
    this.signalService = new SignalService(this.roomService, this.rateLimitService);

    this.healthController = new HealthController(this.roomService, this.metricsService);
    this.roomController = new RoomController(this.roomService);
    this.chatController = new ChatController(this.chatService);
    this.signalController = new SignalController(this.signalService);
    this.moderationController = new ModerationController(this.moderationService);

    this.app = express();
    this.configureExpress();

    this.httpServer = createServer(this.app);
    this.httpServer.headersTimeout = this.config.headersTimeout;
    this.httpServer.requestTimeout = this.config.requestTimeout;

    this.io = new SocketIOServer(this.httpServer, {
      cors: {
        origin: this.config.corsOrigin,
        methods: ["GET", "POST"],
        credentials: true,
      },
      transports: ["polling", "websocket"],
      pingTimeout: this.config.pingTimeout,
      pingInterval: this.config.pingInterval,
      maxHttpBufferSize: this.config.maxHttpBufferSize,
    });

    this.configureSockets();
  }

  private configureExpress(): void {
    this.app.disable("x-powered-by");
    this.app.use(
      cors({
        origin: this.config.corsOrigin,
        credentials: true,
        methods: ["GET", "POST", "OPTIONS"],
      })
    );
    this.app.use(express.json({ limit: "10kb" }));
    this.app.use(new ApiRouter(this.healthController).router);
    this.app.use(ErrorMiddleware.handle);
  }

  private configureSockets(): void {
    const authMiddleware = new SocketAuthMiddleware(this.rateLimitService);
    this.io.use(authMiddleware.handle);

    this.io.on("connection", (socket) => {
      this.metricsService.increment("wsConnectionsTotal");
      Logger.info("WebSocket connection established", {
        socketId: socket.id,
        clientIp: socket.data.clientIp,
      });

      this.roomController.register(this.io, socket);
      this.chatController.register(this.io, socket);
      this.signalController.register(this.io, socket);
      this.moderationController.register(this.io, socket);

      socket.on("disconnect", (reason) => {
        this.metricsService.increment("wsDisconnectsTotal");
        Logger.info("WebSocket connection closed", { socketId: socket.id, reason });

        if (socket.data.clientIp) {
          this.rateLimitService.unregisterIpConnection(socket.data.clientIp);
        }
        this.roomService.handleDisconnect(this.io, socket);
      });
    });
  }

  public listen(portOverride?: number): Promise<number> {
    const targetPort = portOverride ?? this.config.port;
    return new Promise((resolve, reject) => {
      this.httpServer
        .listen(targetPort, () => {
          const addr = this.httpServer.address();
          const actualPort = typeof addr === "object" && addr ? addr.port : targetPort;
          Logger.info(`🔥 Campfire server running on port ${actualPort}`);
          resolve(actualPort);
        })
        .on("error", reject);
    });
  }

  public close(): Promise<void> {
    this.roomService.dispose();
    this.moderationService.dispose();
    return new Promise((resolve) => {
      this.io.emit("server:shutdown", { message: "Server is restarting. Please reconnect shortly." });
      this.io.close(() => {
        this.httpServer.close(() => resolve());
      });
    });
  }
}
