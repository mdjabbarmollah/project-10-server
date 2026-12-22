import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import type { Role } from "../models/user.model.js";

export interface AuthPayload {
  id: string;
  email: string;
  role: Role;
  status: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function signToken(payload: AuthPayload) {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: "7d" });
}

export function verifyToken(token: string): AuthPayload {
  return jwt.verify(token, env.jwtSecret) as AuthPayload;
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Unauthorized — no token provided." });
  }
  try {
    req.user = verifyToken(header.slice(7));
    if (req.user.status === "blocked") {
      return res.status(403).json({ success: false, message: "Your account is blocked." });
    }
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token." });
  }
}

export function roleMiddleware(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ success: false, message: "Unauthorized." });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: "You do not have permission for this action." });
    }
    next();
  };
}
