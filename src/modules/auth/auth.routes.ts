import { Router } from "express";
import { env } from "../../config/env";
import { authMiddleware, signToken } from "../../middleware/auth";
import { User } from "../../models/user.model";
import { auth } from "./auth.instance";

export const authRouter = Router();

// BetterAuth endpoints: /api/auth/sign-up/email, /sign-in/email, /get-session, ...
authRouter.all("/*", async (req, res) => {
  try {
    const url = new URL(req.originalUrl, `http://${req.headers.host || "localhost"}`);
    const isBodyMethod = !["GET", "HEAD"].includes(req.method);
    const request = new Request(url, {
      method: req.method,
      headers: Object.entries(req.headers).reduce<Record<string, string>>((acc, [key, value]) => {
        if (value) acc[key] = Array.isArray(value) ? value.join(", ") : String(value);
        return acc;
      }, {}),
      body: isBodyMethod ? JSON.stringify(req.body ?? {}) : undefined,
    });
    const response = await auth.handler(request);
    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.send(await response.text());
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/** Custom register wrapper — creates the user through BetterAuth and returns a JWT. */
authRouter.post("/register", async (req, res) => {
  try {
    const { name, email, password, bloodGroup, district, upazila, avatar } = req.body;
    if (!name || !email || !password) return res.status(400).json({ success: false, message: "Name, email and password are required." });
    const result = await auth.api.signUpEmail({
      body: { name, email, password, bloodGroup, district, upazila, avatar },
    });
    const user = (result as any).user;
    const token = signToken({ id: user.id, email: user.email, role: "donor", status: "active" });
    res.status(201).json({ success: true, token, user });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || "Registration failed." });
  }
});

/** Custom login wrapper — verifies credentials through BetterAuth and returns a JWT. */
authRouter.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await auth.api.signInEmail({ body: { email, password } });
    const user = (result as any).user;
    if (!user) return res.status(401).json({ success: false, message: "Invalid email or password." });

    const dbUser = await User.findById(user.id);
    if (dbUser?.status === "blocked") return res.status(403).json({ success: false, message: "This account is blocked." });

    const token = signToken({ id: user.id, email: user.email, role: (dbUser?.role as any) || "donor", status: dbUser?.status || "active" });
    res.json({ success: true, token, user: { id: user.id, name: user.name, email: user.email, role: dbUser?.role || "donor" } });
  } catch {
    res.status(401).json({ success: false, message: "Invalid email or password." });
  }
});

authRouter.get("/me", authMiddleware, (req, res) => res.json({ success: true, user: req.user }));

// Health hint for local setup
authRouter.get("/config", (_req, res) => res.json({ betterAuthConfigured: !!env.betterAuthSecret && env.betterAuthSecret !== "dev-secret-change-me" }));
