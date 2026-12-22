import { app } from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { authClient } from "./modules/auth/auth.instance.js";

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
