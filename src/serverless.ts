import type { IncomingMessage, ServerResponse } from "node:http";
import { app } from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { authClient } from "./modules/auth/auth.instance.js";

// Vercel disables its built-in body parser so Express (including the raw-body
// Stripe webhook) receives the untouched request stream.
export const config = { api: { bodyParser: false } };

// Initialize the BetterAuth MongoDB client once per warm serverless container.
const authReady = (async () => {
  if (!env.mongoUri) return;
  try {
    await authClient.connect();
  } catch (error) {
    console.error("[auth] BetterAuth MongoDB connection failed:", error);
  }
})();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  // Reconnect when a cold start or a temporary network error left the
  // container without a database connection. This is cheap when connected.
  await connectDB();
  if (env.mongoUri) {
    // connect() resolves at once when the client is already connected.
    try {
      await authClient.connect();
    } catch (error) {
      console.error("[auth] BetterAuth MongoDB connection failed:", error);
    }
  }
  await authReady;
  return app(req as any, res as any);
}
