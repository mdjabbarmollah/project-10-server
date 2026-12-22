import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { rateLimit, securityHeaders } from "./middleware/security.js";
import { aiRouter } from "./modules/ai/ai.routes.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { donationRouter } from "./modules/donation/donation.routes.js";
import { fundingRouter } from "./modules/funding/funding.routes.js";
import { paymentRouter } from "./modules/payment/payment.routes.js";
import { uploadRouter } from "./modules/upload/upload.routes.js";
import { userRouter } from "./modules/user/user.routes.js";

export const app = express();

app.use(securityHeaders);
app.use(rateLimit(120, 60_000));
const allowedOrigins = Array.from(
  new Set(
    [
      env.clientUrl,
      "https://project-10-client.vercel.app",
      "https://project-10-client-bfafohadmolla-88-7946.vercel.app",
      "http://localhost:3000",
    ]
      .filter(Boolean)
      .map((origin) => origin.replace(/\/+$/, "")),
  ),
);
app.use(cors({ origin: allowedOrigins, credentials: true }));

// Stripe webhook needs the raw body for signature verification
app.use("/api/payments/webhook", express.raw({ type: "application/json" }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (_req, res) => res.json({
  success: true,
  name: "BloodBondhu API",
  message: "This is the API server — there is no web page here. Open http://localhost:3000 for the site.",
  health: "/api/health",
  endpoints: ["/api/auth", "/api/users", "/api/donations", "/api/funding", "/api/ai", "/api/analytics", "/api/upload", "/api/payments/webhook"],
}));

app.get("/api/health", (_req, res) => res.json({ success: true, message: "BloodBondhu API is running.", uptime: process.uptime() }));

app.use("/api/auth", authRouter);
app.use("/api/users", userRouter);
app.use("/api/donations", donationRouter);
app.use("/api/funding", fundingRouter);
app.use("/api/fundings", fundingRouter);
app.use("/api/ai", aiRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/upload", uploadRouter);
app.use("/api/payments", paymentRouter);

app.use(notFound);
app.use(errorHandler);
