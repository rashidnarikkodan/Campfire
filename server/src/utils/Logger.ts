export type LogLevel = "INFO" | "WARN" | "ERROR";

export interface LogContext {
  socketId?: string;
  roomId?: string;
  sessionId?: string;
  event?: string;
  result?: "success" | "failure" | "rate_limited" | "error";
  error?: string;
  [key: string]: unknown;
}

export class Logger {
  private static format(level: LogLevel, message: string, context: LogContext = {}): string {
    const sanitized = { ...context };
    delete sanitized.sdp;
    delete sanitized.candidate;
    delete sanitized.credential;
    delete sanitized.auth;

    return JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      message,
      ...sanitized,
    });
  }

  public static info(message: string, context: LogContext = {}): void {
    console.log(this.format("INFO", message, context));
  }

  public static warn(message: string, context: LogContext = {}): void {
    console.warn(this.format("WARN", message, context));
  }

  public static error(message: string, context: LogContext = {}): void {
    console.error(this.format("ERROR", message, context));
  }
}
