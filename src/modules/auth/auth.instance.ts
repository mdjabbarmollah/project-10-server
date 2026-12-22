import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { MongoClient } from "mongodb";
import { env } from "../../config/env.js";

// BetterAuth uses its own MongoDB client (separate from Mongoose). When no
// MONGODB_URI is configured we use its in-memory adapter so the API can run
// cleanly in demo mode without attempting a localhost connection.
export const authClient = new MongoClient(env.mongoUri || "mongodb://127.0.0.1:27017");

const database = env.mongoUri
  ? mongodbAdapter(authClient.db("bloodbondhu"))
  : memoryAdapter({});

export const auth = betterAuth({
  database,
  secret: env.betterAuthSecret,
  baseURL: env.betterAuthUrl,
  trustedOrigins: [env.clientUrl],
  emailAndPassword: { enabled: true, minPasswordLength: 6 },
  user: {
    additionalFields: {
      bloodGroup: { type: "string", defaultValue: "O+" },
      district: { type: "string", defaultValue: "Dhaka" },
      upazila: { type: "string", defaultValue: "Dhanmondi" },
      role: { type: "string", defaultValue: "donor" },
      status: { type: "string", defaultValue: "active" },
      avatar: { type: "string", required: false },
    },
  },
});
