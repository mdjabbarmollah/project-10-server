import { app } from "./app";
import { connectDB } from "./config/db";
import { env } from "./config/env";
import { authClient } from "./modules/auth/auth.instance";

async function main() {
  await connectDB();
  if (env.mongoUri) {
    try {
      await authClient.connect();
      console.log("[auth] BetterAuth MongoDB client connected");
    } catch (error) {
      console.error("[auth] BetterAuth MongoDB connection failed:", error);
    }
  }
  const server = app.listen(env.port, () => {
    console.log(`[server] BloodBondhu API listening on http://localhost:${env.port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[server] ${signal} received — shutting down gracefully`);
    server.close(async () => {
      try {
        await authClient.close();
        const mongoose = await import("mongoose");
        await mongoose.default.disconnect();
      } catch { /* nothing to close */ }
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main();
