export interface MetricsCounters {
  wsConnectionsTotal: number;
  wsDisconnectsTotal: number;
  reconnectsTotal: number;
  webrtcFailuresTotal: number;
  signalingErrorsTotal: number;
  turnUsageTotal: number;
  messagesSentTotal: number;
  campfiresCreatedTotal: number;
  joinFailuresTotal: number;
}

export class MetricsService {
  private counters: MetricsCounters = {
    wsConnectionsTotal: 0,
    wsDisconnectsTotal: 0,
    reconnectsTotal: 0,
    webrtcFailuresTotal: 0,
    signalingErrorsTotal: 0,
    turnUsageTotal: 0,
    messagesSentTotal: 0,
    campfiresCreatedTotal: 0,
    joinFailuresTotal: 0,
  };

  private closedCampfireDurations: number[] = [];

  public increment(key: keyof MetricsCounters): void {
    this.counters[key]++;
  }

  public recordCampfireDuration(durationMs: number): void {
    this.closedCampfireDurations.push(durationMs);
    if (this.closedCampfireDurations.length > 500) {
      this.closedCampfireDurations.shift();
    }
  }

  public getSnapshot(activeRooms: number, activePeers: number) {
    const memory = process.memoryUsage();
    const cpu = process.cpuUsage();
    const totalDurations = this.closedCampfireDurations.reduce((a, b) => a + b, 0);
    const avgCampfireDurationMs =
      this.closedCampfireDurations.length > 0
        ? Math.round(totalDurations / this.closedCampfireDurations.length)
        : 0;

    return {
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      activeCampfires: activeRooms,
      activeParticipants: activePeers,
      counters: { ...this.counters },
      analytics: {
        avgCampfireDurationMs,
        avgCampfireDurationSeconds: Math.round(avgCampfireDurationMs / 1000),
      },
      system: {
        memoryHeapUsedMB: (memory.heapUsed / (1024 * 1024)).toFixed(2),
        memoryHeapTotalMB: (memory.heapTotal / (1024 * 1024)).toFixed(2),
        memoryRssMB: (memory.rss / (1024 * 1024)).toFixed(2),
        cpuUserMs: Math.round(cpu.user / 1000),
        cpuSystemMs: Math.round(cpu.system / 1000),
      },
      databaseLatencyMs: 0,
      redisLatencyMs: 0,
    };
  }

  public reset(): void {
    this.counters = {
      wsConnectionsTotal: 0,
      wsDisconnectsTotal: 0,
      reconnectsTotal: 0,
      webrtcFailuresTotal: 0,
      signalingErrorsTotal: 0,
      turnUsageTotal: 0,
      messagesSentTotal: 0,
      campfiresCreatedTotal: 0,
      joinFailuresTotal: 0,
    };
    this.closedCampfireDurations = [];
  }
}
