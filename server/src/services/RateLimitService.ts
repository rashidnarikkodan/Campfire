export interface RateLimitConfig {
  maxEvents: number;
  windowMs: number;
}

export class RateLimitService {
  private readonly eventRecords = new Map<string, number[]>();
  private readonly activeIpConnections = new Map<string, number>();
  private readonly maxConnectionsPerIp = 10;

  private checkWindow(key: string, config: RateLimitConfig): boolean {
    const now = Date.now();
    const timestamps = this.eventRecords.get(key) || [];
    const valid = timestamps.filter((t) => now - t < config.windowMs);

    if (valid.length >= config.maxEvents) return false;

    valid.push(now);
    this.eventRecords.set(key, valid);
    return true;
  }

  public checkSocketLimit(socketId: string, eventName: string, config: RateLimitConfig): boolean {
    return this.checkWindow(`socket:${socketId}:${eventName}`, config);
  }

  public checkIpLimit(ip: string, eventName: string, config: RateLimitConfig): boolean {
    return this.checkWindow(`ip:${ip}:${eventName}`, config);
  }

  public registerIpConnection(ip: string): boolean {
    const current = this.activeIpConnections.get(ip) || 0;
    if (current >= this.maxConnectionsPerIp) return false;
    this.activeIpConnections.set(ip, current + 1);
    return true;
  }

  public unregisterIpConnection(ip: string): void {
    const current = this.activeIpConnections.get(ip) || 0;
    if (current <= 1) {
      this.activeIpConnections.delete(ip);
    } else {
      this.activeIpConnections.set(ip, current - 1);
    }
  }

  public cleanupSocket(socketId: string): void {
    const prefix = `socket:${socketId}:`;
    for (const key of this.eventRecords.keys()) {
      if (key.startsWith(prefix)) {
        this.eventRecords.delete(key);
      }
    }
  }

  public reset(): void {
    this.eventRecords.clear();
    this.activeIpConnections.clear();
  }
}
