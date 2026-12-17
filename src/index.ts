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
  app.listen(env.port, () => {
    console.log(`[server] BloodBondhu API listening on http://localhost:${env.port}`);
  });
}

main();
