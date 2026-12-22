import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || "development",
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  mongoUri: process.env.MONGODB_URI || "",
  betterAuthSecret: process.env.BETTER_AUTH_SECRET || "bloodbondhu-local-dev-secret-2026-change-in-production-0001",
  betterAuthUrl: process.env.BETTER_AUTH_URL || "http://localhost:5000",
  jwtSecret: process.env.JWT_SECRET || "dev-jwt-secret-change-me",
  imageBbKey: process.env.IMAGEBB_API_KEY || "",
  aiProvider: (process.env.AI_PROVIDER || "gemini").toLowerCase(),
  aiApiKey: process.env.AI_API_KEY || "",
  aiModel: process.env.AI_MODEL || "gemini-3.5-flash-lite",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  // Prefer SSLCommerz (BDT-native) whenever its credentials are available.
  paymentProvider: (process.env.PAYMENT_PROVIDER || (process.env.SSLCOMMERZ_STORE_ID ? "sslcommerz" : "stripe")).toLowerCase(),
  sslStoreId: process.env.SSLCOMMERZ_STORE_ID || "",
  sslStorePass: process.env.SSLCOMMERZ_STORE_PASSWORD || "",
  serverUrl: process.env.SERVER_URL || "http://localhost:5000",
};
