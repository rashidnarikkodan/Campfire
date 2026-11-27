export type PresenceState = "JOINING" | "CONNECTED" | "RECONNECTING" | "DISCONNECTED";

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
