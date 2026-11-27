import type { Socket } from "socket.io";
import { AppError } from "./AppError.js";
import { Logger } from "./Logger.js";

export function withSocketErrorHandler<T extends unknown[]>(
  socket: Socket,
  defaultEvent: string,
  handler: (...args: T) => Promise<void> | void
): (...args: T) => void {
  const handleError = (err: unknown) => {
    if (err instanceof AppError) {
      socket.emit(err.socketEvent || defaultEvent, {
        code: err.code,
        message: err.message,
      });
      return;
    }

    Logger.error("Unhandled socket error", {
      socketId: socket.id,
      event: defaultEvent,
      error: err instanceof Error ? err.message : String(err),
    });
    socket.emit(defaultEvent, {
      code: "SERVER_ERROR",
      message: "An unexpected error occurred.",
    });
  };

  return (...args: T) => {
    try {
      const result = handler(...args);
      if (result instanceof Promise) {
        result.catch(handleError);
      }
    } catch (err) {
      handleError(err);
    }
  };
}
