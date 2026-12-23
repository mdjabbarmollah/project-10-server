import mongoose from "mongoose";
import { env } from "./env.js";

let connecting: Promise<void> | null = null;

export async function connectDB() {
  if (!env.mongoUri) {
    console.warn("[db] MONGODB_URI is not set — running without a database (demo mode).");
    return;
  }
  if (mongoose.connection.readyState === 1) return;
  if (connecting) return connecting;

  connecting = mongoose
    .connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 })
    .then(() => {
      console.log("[db] MongoDB connected");
    })
    .catch((error) => {
      console.error("[db] MongoDB connection failed:", error?.message || error);
    })
    .finally(() => {
      connecting = null;
    });
  return connecting;
}
