import dotenv from "dotenv";
import { CampfireServer } from "./CampfireServer.js";
import { Logger } from "./utils/Logger.js";

dotenv.config();

async function bootstrap(): Promise<void> {
  const server = new CampfireServer();
  await server.listen();

  const shutdown = async (signal: string) => {
    Logger.info(`🔥 ${signal} received. Initiating graceful shutdown...`);
    try {
      await server.close();
      Logger.info("Clean shutdown complete.");
      process.exit(0);
    } catch (err) {
      Logger.warn("Error during shutdown:", { error: String(err) });
      process.exit(1);
    }
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

bootstrap().catch((err) => {
  console.error("Fatal error starting server:", err);
  process.exit(1);
});
