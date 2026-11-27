export interface ServerConfigOptions {
  port?: number;
  corsOrigin?: boolean | string | string[];
}

export class ServerConfig {
  public readonly port: number;
  public readonly corsOrigin: boolean | string | string[];
  public readonly headersTimeout = 10_000;
  public readonly requestTimeout = 15_000;
  public readonly pingTimeout = 20_000;
  public readonly pingInterval = 10_000;
  public readonly maxHttpBufferSize = 64 * 1024;

  constructor(options: ServerConfigOptions = {}) {
    this.port = options.port ?? Number(process.env.PORT || 3001);
    this.corsOrigin = options.corsOrigin ?? this.parseCorsOrigin(process.env.CORS_ORIGIN);
  }

  private parseCorsOrigin(raw?: string): boolean | string[] {
    const value = raw?.trim();
    if (!value || value === "*") return true;

    return value
      .split(",")
      .map((origin) => origin.trim().replace(/\/+$/, ""))
      .filter(Boolean);
  }
}
