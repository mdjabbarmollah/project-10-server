import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/user.model.js";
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

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Unauthorized — no token provided." });
  }
  let payload: AuthPayload;
  try {
    payload = verifyToken(header.slice(7));
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token." });
  }

  // Read the current role and status from the database so role changes and
  // blocks take effect immediately, without waiting for the user to sign in again.
  try {
    const dbUser = await User.findById(payload.id).select("email role status").lean();
    if (dbUser) {
      req.user = {
        id: String(dbUser._id),
        email: dbUser.email,
        role: dbUser.role as Role,
        status: dbUser.status,
      };
    } else {
      req.user = payload;
    }
  } catch {
    req.user = payload;
  }

  if (req.user.status === "blocked") {
    return res.status(403).json({ success: false, message: "Your account is blocked." });
  }
  next();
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
