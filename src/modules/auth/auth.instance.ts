import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { MongoClient } from "mongodb";
import { env } from "../../config/env";

// BetterAuth uses its own MongoDB client (separate from Mongoose).
// A local fallback URI keeps the module importable when no credentials are configured.
export const authClient = new MongoClient(env.mongoUri || "mongodb://127.0.0.1:27017");

export const auth = betterAuth({
  database: mongodbAdapter(authClient.db("bloodbondhu")),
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
