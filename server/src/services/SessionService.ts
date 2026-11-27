import { randomUUID } from "crypto";
import { SESSION_TTL_MS } from "../config/constants.js";
import { NameGenerator } from "../utils/NameGenerator.js";

export type PresenceState = "JOINING" | "CONNECTED" | "RECONNECTING" | "DISCONNECTED";

export interface ParticipantSession {
  sessionId: string;
  displayName: string;
  createdAt: number;
  lastActiveAt: number;
  currentRoomId: string | null;
  presenceState: PresenceState;
  activeSocketId: string | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class SessionService {
  private readonly sessions = new Map<string, ParticipantSession>();

  public isValidUuid(id: unknown): id is string {
    return typeof id === "string" && UUID_REGEX.test(id.trim());
  }

  public getOrCreate(candidateId?: unknown, candidateDisplayName?: unknown): ParticipantSession {
    const validId = this.isValidUuid(candidateId) ? candidateId.trim().toLowerCase() : null;
    const now = Date.now();

    if (validId && this.sessions.has(validId)) {
      const existing = this.sessions.get(validId)!;
      existing.lastActiveAt = now;

      if (typeof candidateDisplayName === "string" && candidateDisplayName.trim().length > 0) {
        const cleanName = candidateDisplayName.trim().slice(0, 32);
        if (cleanName) existing.displayName = cleanName;
      }
      return existing;
    }

    const sessionId = validId || randomUUID();
    const cleanName =
      typeof candidateDisplayName === "string" && candidateDisplayName.trim().length > 0
        ? candidateDisplayName.trim().slice(0, 32)
        : NameGenerator.generatePeerName(sessionId);

    const session: ParticipantSession = {
      sessionId,
      displayName: cleanName,
      createdAt: now,
      lastActiveAt: now,
      currentRoomId: null,
      presenceState: "JOINING",
      activeSocketId: null,
    };

    this.sessions.set(sessionId, session);
    return session;
  }

  public get(sessionId: string): ParticipantSession | undefined {
    return this.sessions.get(sessionId);
  }

  public touch(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) session.lastActiveAt = Date.now();
  }

  public updateName(sessionId: string, newName: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    const cleanName = newName.trim().slice(0, 32);
    if (!cleanName) return false;

    session.displayName = cleanName;
    session.lastActiveAt = Date.now();
    return true;
  }

  public pruneExpired(): void {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.presenceState === "DISCONNECTED" && now - session.lastActiveAt > SESSION_TTL_MS) {
        this.sessions.delete(sessionId);
      }
    }
  }

  public reset(): void {
    this.sessions.clear();
  }
}
