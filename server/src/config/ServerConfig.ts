export interface ServerConfigOptions {
  port?: number;
  corsOrigin?: boolean | string | string[];
}

export class ServerConfig {
  public readonly port: number;
  public readonly corsOrigin: boolean | string | string[];
  public readonly headersTimeout = 10000;
  public readonly requestTimeout = 15000;
  public readonly pingTimeout = 20000;
  public readonly pingInterval = 10000;
  public readonly maxHttpBufferSize = 64 * 1024;

  constructor(options: ServerConfigOptions = {}) {
    this.port = options.port ?? parseInt(process.env.PORT || "3001", 10);
    if (options.corsOrigin !== undefined) {
      this.corsOrigin = options.corsOrigin;
    } else if (process.env.CORS_ORIGIN && process.env.CORS_ORIGIN.trim() !== "*") {
      this.corsOrigin = process.env.CORS_ORIGIN.split(",")
        .map((o) => o.trim().replace(/\/+$/, ""))
        .filter(Boolean);
    } else {
      this.corsOrigin = true;
    }
  }
}
