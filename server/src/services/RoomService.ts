import { randomUUID } from "crypto";
import type { Server as SocketIOServer, Socket } from "socket.io";
import {
  MAX_CHAT_HISTORY_PER_ROOM,
  MAX_ROOM_SIZE,
  RECONNECT_GRACE_MS,
} from "../config/constants.js";
import { AppError } from "../utils/AppError.js";
import { NameGenerator } from "../utils/NameGenerator.js";
import type { MetricsService } from "./MetricsService.js";
import type { RateLimitService } from "./RateLimitService.js";
import type { PresenceState, SessionService } from "./SessionService.js";

export interface PeerInfo {
  socketId: string;
  sessionId: string;
  displayName: string;
  presenceState: PresenceState;
  isSpeaking: boolean;
  isMuted: boolean;
  joinedAt: number;
  lastSeenAt: number;
}

export interface RoomMessage {
  id: string;
  seq: number;
  senderId: string;
  sessionId: string;
  senderName: string;
  text: string;
  timestamp: number;
  isSystem: boolean;
}

export interface Room {
  id: string;
  isPrivate: boolean;
  peers: Map<string, PeerInfo>;
  createdAt: number;
  lastStokedAt?: number;
  stokeCount: number;
  recentMessages: RoomMessage[];
  messageSequence: number;
}

export class RoomService {
  public readonly rooms = new Map<string, Room>();
  public readonly socketRoom = new Map<string, string>();
  public readonly socketSession = new Map<string, string>();
  public readonly reconnectTimers = new Map<string, NodeJS.Timeout>();
  private cleanupInterval: NodeJS.Timeout | null = null;
  private cooldownChecker: ((socket: Socket) => number) | null = null;

  constructor(
    private readonly metrics: MetricsService,
    private readonly sessionService: SessionService,
    private readonly rateLimitService: RateLimitService
  ) {
    this.cleanupInterval = setInterval(() => this.pruneStale(), 30000);
    if (this.cleanupInterval.unref) this.cleanupInterval.unref();
  }

  public setCooldownChecker(checker: (socket: Socket) => number): void {
    this.cooldownChecker = checker;
  }

  public getSocketRoom(socketId: string): string | undefined {
    return this.socketRoom.get(socketId);
  }

  public getSocketSession(socketId: string): string | undefined {
    return this.socketSession.get(socketId);
  }

  public getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  public ensureRoom(roomId: string, isPrivate: boolean = false): Room {
    const existing = this.rooms.get(roomId);
    if (existing) return existing;

    this.metrics.increment("campfiresCreatedTotal");
    const room: Room = {
      id: roomId,
      isPrivate: Boolean(isPrivate),
      peers: new Map(),
      createdAt: Date.now(),
      stokeCount: 0,
      recentMessages: [],
      messageSequence: 0,
    };
    this.rooms.set(roomId, room);
    return room;
  }

  public findOrCreateRoom(targetRoomId?: unknown, isPrivate: boolean = false): string {
    if (typeof targetRoomId === "string" && targetRoomId.trim()) {
      const cleanId = targetRoomId.trim().toLowerCase().slice(0, 32);
      this.ensureRoom(cleanId, isPrivate);
      return cleanId;
    }

    for (const [roomId, room] of this.rooms.entries()) {
      const activePeerCount = Array.from(room.peers.values()).filter(
        (p) =>
          p.presenceState === "CONNECTED" ||
          p.presenceState === "JOINING" ||
          p.presenceState === "RECONNECTING"
      ).length;
      if (!room.isPrivate && activePeerCount < MAX_ROOM_SIZE) return roomId;
    }

    let newId = NameGenerator.generateRoomCode();
    if (this.rooms.has(newId)) {
      newId = `${newId}-${Math.floor(Math.random() * 100)}`;
    }
    this.ensureRoom(newId, isPrivate);
    return newId;
  }

  public addRoomMessage(roomId: string, messageData: Omit<RoomMessage, "seq">): RoomMessage | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    room.messageSequence = (room.messageSequence || 0) + 1;
    const fullMessage: RoomMessage = { ...messageData, seq: room.messageSequence };
    room.recentMessages.push(fullMessage);
    if (room.recentMessages.length > MAX_CHAT_HISTORY_PER_ROOM) {
      room.recentMessages = room.recentMessages.slice(-MAX_CHAT_HISTORY_PER_ROOM);
    }
    return fullMessage;
  }

  public handleJoinRequest(
    io: SocketIOServer,
    socket: Socket,
    data?: { roomId?: unknown; displayName?: unknown; sessionId?: unknown; isPrivate?: unknown }
  ): void {
    if (!this.rateLimitService.checkSocketLimit(socket.id, "room:join", { maxEvents: 5, windowMs: 5000 })) {
      throw new AppError("Joining rooms too quickly.", 429, "RATE_LIMITED", "room:error");
    }
    const roomIdRaw = typeof data?.roomId === "string" ? data.roomId.trim().slice(0, 64) : undefined;
    const isPrivate = Boolean(data?.isPrivate);
    const targetRoomId = this.findOrCreateRoom(roomIdRaw || undefined, isPrivate);
    this.joinRoom(io, socket, targetRoomId, data?.displayName, data?.sessionId, isPrivate);
  }

  public joinRoom(
    io: SocketIOServer,
    socket: Socket,
    roomId: string,
    displayNameCandidate?: unknown,
    sessionIdCandidate?: unknown,
    isPrivate: boolean = false
  ): void {
    const cooldownRemaining = this.cooldownChecker?.(socket) ?? 0;
    if (cooldownRemaining > 0) {
      this.metrics.increment("joinFailuresTotal");
      socket.emit("mod:cooldown", { remainingMs: cooldownRemaining });
      return;
    }

    const room = this.ensureRoom(roomId, isPrivate);
    const session = this.sessionService.getOrCreate(
      sessionIdCandidate || socket.handshake.auth?.sessionId,
      displayNameCandidate || socket.handshake.auth?.displayName
    );
    const sessionId = session.sessionId;

    const existingTimer = this.reconnectTimers.get(sessionId);
    if (existingTimer) {
      this.metrics.increment("reconnectsTotal");
      clearTimeout(existingTimer);
      this.reconnectTimers.delete(sessionId);
    }

    const existingPeer = room.peers.get(sessionId);
    if (!existingPeer && room.peers.size >= MAX_ROOM_SIZE) {
      this.metrics.increment("joinFailuresTotal");
      socket.emit("room:full", { roomId });
      return;
    }

    const currentSocketRoom = this.socketRoom.get(socket.id);
    if (currentSocketRoom && currentSocketRoom !== roomId) {
      this.leaveRoom(io, socket, false);
    }

    const now = Date.now();

    if (existingPeer && existingPeer.socketId !== socket.id) {
      const oldSocketId = existingPeer.socketId;
      this.socketRoom.delete(oldSocketId);
      this.socketSession.delete(oldSocketId);
      const oldSocket = io.sockets.sockets.get(oldSocketId);
      if (oldSocket) {
        oldSocket.leave(roomId);
        oldSocket.emit("room:replaced", { reason: "Connected from another tab or device." });
      }
    }

    const peerInfo: PeerInfo = {
      socketId: socket.id,
      sessionId,
      displayName: session.displayName,
      presenceState: "CONNECTED",
      isSpeaking: false,
      isMuted: false,
      joinedAt: existingPeer ? existingPeer.joinedAt : now,
      lastSeenAt: now,
    };

    room.peers.set(sessionId, peerInfo);
    this.socketRoom.set(socket.id, roomId);
    this.socketSession.set(socket.id, sessionId);
    session.currentRoomId = roomId;
    session.presenceState = "CONNECTED";
    session.activeSocketId = socket.id;

    socket.join(roomId);

    const peerList = Array.from(room.peers.values()).filter((p) => p.sessionId !== sessionId);
    socket.emit("room:joined", {
      roomId,
      peerInfo,
      peers: peerList,
      createdAt: room.createdAt,
      stokeCount: room.stokeCount,
      sessionId,
      recentMessages: room.recentMessages || [],
    });

    if (existingPeer) {
      socket.to(roomId).emit("room:peer-presence", {
        socketId: socket.id,
        sessionId,
        displayName: session.displayName,
        presenceState: "CONNECTED",
      });
    } else {
      socket.to(roomId).emit("room:peer-joined", { peer: peerInfo });
      const sysMsg = this.addRoomMessage(roomId, {
        id: randomUUID(),
        senderId: "system",
        sessionId: "system",
        senderName: "Campfire",
        text: `${session.displayName} joined the fire circle.`,
        timestamp: now,
        isSystem: true,
      });
      if (sysMsg) io.to(roomId).emit("chat:message", sysMsg);
    }
  }

  public leaveRoom(io: SocketIOServer, socket: Socket, isExplicitLeave: boolean = true): void {
    const roomId = this.socketRoom.get(socket.id);
    const sessionId = this.socketSession.get(socket.id);
    if (!roomId) return;

    const room = this.rooms.get(roomId);
    if (room && sessionId) {
      const peer = room.peers.get(sessionId);
      const timer = this.reconnectTimers.get(sessionId);
      if (timer) {
        clearTimeout(timer);
        this.reconnectTimers.delete(sessionId);
      }

      if (peer && peer.socketId === socket.id) {
        room.peers.delete(sessionId);
        const session = this.sessionService.get(sessionId);
        if (session) {
          session.currentRoomId = null;
          session.presenceState = "DISCONNECTED";
          session.activeSocketId = null;
        }

        socket.to(roomId).emit("room:peer-left", {
          socketId: socket.id,
          sessionId,
          displayName: peer.displayName,
        });

        if (isExplicitLeave) {
          const sysMsg = this.addRoomMessage(roomId, {
            id: randomUUID(),
            senderId: "system",
            sessionId: "system",
            senderName: "Campfire",
            text: `${peer.displayName} stepped away into the night.`,
            timestamp: Date.now(),
            isSystem: true,
          });
          if (sysMsg) io.to(roomId).emit("chat:message", sysMsg);
        }

        if (room.peers.size === 0) {
          this.metrics.recordCampfireDuration(Date.now() - room.createdAt);
          this.rooms.delete(roomId);
        }
      }
    }

    socket.leave(roomId);
    this.socketRoom.delete(socket.id);
    this.socketSession.delete(socket.id);
  }

  public handleDisconnect(io: SocketIOServer, socket: Socket): void {
    this.rateLimitService.cleanupSocket(socket.id);
    const roomId = this.socketRoom.get(socket.id);
    const sessionId = this.socketSession.get(socket.id);

    if (!roomId || !sessionId) {
      this.socketRoom.delete(socket.id);
      this.socketSession.delete(socket.id);
      return;
    }

    const room = this.rooms.get(roomId);
    const peer = room?.peers.get(sessionId);
    if (!room || !peer || peer.socketId !== socket.id) {
      this.socketRoom.delete(socket.id);
      this.socketSession.delete(socket.id);
      return;
    }

    const session = this.sessionService.get(sessionId);
    peer.presenceState = "RECONNECTING";
    peer.lastSeenAt = Date.now();
    if (session) session.presenceState = "RECONNECTING";

    socket.to(roomId).emit("room:peer-presence", {
      socketId: socket.id,
      sessionId,
      displayName: peer.displayName,
      presenceState: "RECONNECTING",
    });

    const existingTimer = this.reconnectTimers.get(sessionId);
    if (existingTimer) clearTimeout(existingTimer);

    const timer = setTimeout(() => {
      this.reconnectTimers.delete(sessionId);
      const currentRoom = this.rooms.get(roomId);
      const currentPeer = currentRoom?.peers.get(sessionId);
      if (!currentRoom || !currentPeer) return;

      if (currentPeer.presenceState === "RECONNECTING" && currentPeer.socketId === socket.id) {
        currentRoom.peers.delete(sessionId);
        if (session) {
          session.currentRoomId = null;
          session.presenceState = "DISCONNECTED";
          session.activeSocketId = null;
        }

        io.to(roomId).emit("room:peer-left", {
          socketId: socket.id,
          sessionId,
          displayName: currentPeer.displayName,
        });

        const sysMsg = this.addRoomMessage(roomId, {
          id: randomUUID(),
          senderId: "system",
          sessionId: "system",
          senderName: "Campfire",
          text: `${currentPeer.displayName} stepped away into the night.`,
          timestamp: Date.now(),
          isSystem: true,
        });
        if (sysMsg) io.to(roomId).emit("chat:message", sysMsg);

        if (currentRoom.peers.size === 0) {
          this.metrics.recordCampfireDuration(Date.now() - currentRoom.createdAt);
          this.rooms.delete(roomId);
        }
      }
    }, RECONNECT_GRACE_MS);

    this.reconnectTimers.set(sessionId, timer);
    this.socketRoom.delete(socket.id);
    this.socketSession.delete(socket.id);
  }

  public updateName(io: SocketIOServer, socket: Socket, data: { displayName?: unknown }): void {
    if (!this.rateLimitService.checkSocketLimit(socket.id, "update-name", { maxEvents: 3, windowMs: 10000 })) {
      throw new AppError("Updating name too frequently.", 429, "RATE_LIMITED", "room:error");
    }
    const displayName = typeof data?.displayName === "string" ? data.displayName : "";
    const roomId = this.socketRoom.get(socket.id);
    const sessionId = this.socketSession.get(socket.id);
    if (!roomId || !sessionId) return;

    const peer = this.rooms.get(roomId)?.peers.get(sessionId);
    if (!peer) return;

    const oldName = peer.displayName;
    const newName = displayName.trim().slice(0, 32);
    if (!newName || newName === oldName) return;

    peer.displayName = newName;
    this.sessionService.updateName(sessionId, newName);

    io.to(roomId).emit("room:peer-updated", { socketId: socket.id, sessionId, displayName: newName });

    const updateMsg = this.addRoomMessage(roomId, {
      id: randomUUID(),
      senderId: "system",
      sessionId: "system",
      senderName: "Campfire",
      text: `${oldName} is now known as ${newName}.`,
      timestamp: Date.now(),
      isSystem: true,
    });
    if (updateMsg) io.to(roomId).emit("chat:message", updateMsg);
  }

  public setVoiceSpeaking(socket: Socket, data: { roomId?: unknown; isSpeaking?: unknown }): void {
    if (!this.rateLimitService.checkSocketLimit(socket.id, "voice:speaking", { maxEvents: 20, windowMs: 5000 })) return;
    const roomId = typeof data?.roomId === "string" ? data.roomId : undefined;
    const isSpeaking = typeof data?.isSpeaking === "boolean" ? data.isSpeaking : false;
    const currentRoomId = this.socketRoom.get(socket.id);
    const sessionId = this.socketSession.get(socket.id);

    if (roomId && currentRoomId === roomId && sessionId) {
      const peer = this.rooms.get(roomId)?.peers.get(sessionId);
      if (peer) {
        peer.isSpeaking = isSpeaking;
        this.sessionService.touch(sessionId);
      }
      socket.to(roomId).emit("voice:speaking", { socketId: socket.id, sessionId, isSpeaking });
    }
  }

  public stokeFire(io: SocketIOServer, socket: Socket): void {
    if (!this.rateLimitService.checkSocketLimit(socket.id, "stoke", { maxEvents: 5, windowMs: 5000 })) return;
    const roomId = this.socketRoom.get(socket.id);
    const sessionId = this.socketSession.get(socket.id);
    if (!roomId || !sessionId) return;

    const room = this.rooms.get(roomId);
    if (!room) return;

    const peer = room.peers.get(sessionId);
    room.stokeCount = (room.stokeCount || 0) + 1;
    room.lastStokedAt = Date.now();
    this.sessionService.touch(sessionId);

    io.to(roomId).emit("campfire:stoked", {
      socketId: socket.id,
      sessionId,
      displayName: peer?.displayName || "Someone",
      stokeCount: room.stokeCount,
      timestamp: Date.now(),
    });
  }

  public broadcastTyping(socket: Socket, data: { isTyping?: unknown }): void {
    if (!this.rateLimitService.checkSocketLimit(socket.id, "typing", { maxEvents: 10, windowMs: 5000 })) return;
    const isTyping = Boolean(data?.isTyping);
    const roomId = this.socketRoom.get(socket.id);
    const sessionId = this.socketSession.get(socket.id);
    if (!roomId || !sessionId) return;

    const peer = this.rooms.get(roomId)?.peers.get(sessionId);
    socket.to(roomId).emit("chat:typing", {
      socketId: socket.id,
      sessionId,
      displayName: peer?.displayName || "Someone",
      isTyping,
    });
  }

  public getStats(): { activeRooms: number; activePeers: number } {
    let totalPeers = 0;
    for (const room of this.rooms.values()) {
      totalPeers += room.peers.size;
    }
    return { activeRooms: this.rooms.size, activePeers: totalPeers };
  }

  public pruneStale(): void {
    const now = Date.now();
    for (const [roomId, room] of this.rooms.entries()) {
      for (const [sessionId, peer] of room.peers.entries()) {
        if (peer.presenceState === "RECONNECTING" && now - peer.lastSeenAt > RECONNECT_GRACE_MS + 5000) {
          room.peers.delete(sessionId);
          const timer = this.reconnectTimers.get(sessionId);
          if (timer) {
            clearTimeout(timer);
            this.reconnectTimers.delete(sessionId);
          }
        }
      }
      if (room.peers.size === 0) this.rooms.delete(roomId);
    }
    this.sessionService.pruneExpired();
  }

  public reset(): void {
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();
    this.rooms.clear();
    this.socketRoom.clear();
    this.socketSession.clear();
  }

  public dispose(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }
}
