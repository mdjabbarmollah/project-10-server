import type { IncomingMessage, ServerResponse } from "node:http";
import { app } from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { authClient } from "./modules/auth/auth.instance.js";

// Vercel disables its built-in body parser so Express (including the raw-body
// Stripe webhook) receives the untouched request stream.
export const config = { api: { bodyParser: false } };

// Initialize shared connections once per warm serverless container.
const initialized = (async () => {
  await connectDB();
  if (env.mongoUri) {
    try {
      await authClient.connect();
    } catch (error) {
      console.error("[auth] BetterAuth MongoDB connection failed:", error);
    }
  }
})();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await initialized;
  return app(req as any, res as any);
}
