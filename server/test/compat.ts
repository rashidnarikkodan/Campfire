import type { Server as SocketIOServer, Socket } from "socket.io";
import { RECONNECT_GRACE_MS } from "../src/config/constants.js";
import { ChatController } from "../src/controllers/ChatController.js";
import { ModerationController } from "../src/controllers/ModerationController.js";
import { RoomController } from "../src/controllers/RoomController.js";
import { SignalController } from "../src/controllers/SignalController.js";
import { ChatService } from "../src/services/ChatService.js";
import { MetricsService, type MetricsCounters } from "../src/services/MetricsService.js";
import { ModerationService } from "../src/services/ModerationService.js";
import { RateLimitService, type RateLimitConfig } from "../src/services/RateLimitService.js";
import { RoomService } from "../src/services/RoomService.js";
import { SessionService } from "../src/services/SessionService.js";
import { SignalService } from "../src/services/SignalService.js";

const metricsService = new MetricsService();
const rateLimitService = new RateLimitService();
const sessionService = new SessionService();
const roomService = new RoomService(metricsService, sessionService, rateLimitService);
const moderationService = new ModerationService(roomService, rateLimitService);
roomService.setCooldownChecker((socket) => moderationService.getJoinCooldownRemaining(socket));

const chatService = new ChatService(roomService, rateLimitService, metricsService);
const signalService = new SignalService(roomService, rateLimitService);

const roomController = new RoomController(roomService);
const chatController = new ChatController(chatService);
const signalController = new SignalController(signalService);
const moderationController = new ModerationController(moderationService);

export { RECONNECT_GRACE_MS };
export const rooms = roomService.rooms;

export const getOrCreateSession = (id?: unknown, name?: unknown) => sessionService.getOrCreate(id, name);
export const getSession = (id: string) => sessionService.get(id);
export const updateSessionName = (id: string, name: string) => sessionService.updateName(id, name);
export const isValidUuid = (id: unknown): id is string => sessionService.isValidUuid(id);
export const resetSessionsForTesting = () => sessionService.reset();

export const findOrCreateRoom = (id?: unknown, isPrivate?: boolean) => roomService.findOrCreateRoom(id, isPrivate);
export const joinRoom = (
  io: SocketIOServer,
  socket: Socket,
  roomId: string,
  displayName?: unknown,
  sessionId?: unknown,
  isPrivate?: boolean
) => roomService.joinRoom(io, socket, roomId, displayName, sessionId, isPrivate);
export const leaveRoom = (io: SocketIOServer, socket: Socket, isExplicit?: boolean) =>
  roomService.leaveRoom(io, socket, isExplicit);
export const handleDisconnect = (io: SocketIOServer, socket: Socket) => roomService.handleDisconnect(io, socket);
export const registerRoomHandlers = (io: SocketIOServer, socket: Socket) => roomController.register(io, socket);
export const getStats = () => roomService.getStats();
export const resetRoomsForTesting = () => roomService.reset();

export const sanitizeText = (input: string) => ChatService.sanitizeText(input);
export const registerChatHandlers = (io: SocketIOServer, socket: Socket) => chatController.register(io, socket);
export const registerSignalHandlers = (io: SocketIOServer, socket: Socket) => signalController.register(io, socket);
export const registerModerationHandlers = (io: SocketIOServer, socket: Socket) =>
  moderationController.register(io, socket);
export const resetModerationForTesting = () => moderationService.reset();

export const checkIpRateLimit = (ip: string, event: string, cfg: RateLimitConfig) =>
  rateLimitService.checkIpLimit(ip, event, cfg);
export const registerIpConnection = (ip: string) => rateLimitService.registerIpConnection(ip);
export const unregisterIpConnection = (ip: string) => rateLimitService.unregisterIpConnection(ip);
export const resetRateLimitsForTesting = () => rateLimitService.reset();

export const getMetricsSnapshot = (activeRooms: number, activePeers: number) =>
  metricsService.getSnapshot(activeRooms, activePeers);
export const resetMetricsForTesting = () => metricsService.reset();
export const incrementMetric: Record<string, () => void> = {
  wsConnections: () => metricsService.increment("wsConnectionsTotal" as keyof MetricsCounters),
  wsDisconnects: () => metricsService.increment("wsDisconnectsTotal" as keyof MetricsCounters),
  reconnects: () => metricsService.increment("reconnectsTotal" as keyof MetricsCounters),
  webrtcFailures: () => metricsService.increment("webrtcFailuresTotal" as keyof MetricsCounters),
  signalingErrors: () => metricsService.increment("signalingErrorsTotal" as keyof MetricsCounters),
  turnUsage: () => metricsService.increment("turnUsageTotal" as keyof MetricsCounters),
  messagesSent: () => metricsService.increment("messagesSentTotal" as keyof MetricsCounters),
  campfiresCreated: () => metricsService.increment("campfiresCreatedTotal" as keyof MetricsCounters),
  joinFailures: () => metricsService.increment("joinFailuresTotal" as keyof MetricsCounters),
};
