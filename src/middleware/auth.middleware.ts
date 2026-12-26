import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../config/auth.js";
import { verifyAccessToken } from "../config/jwt.js";

export interface AuthenticatedUser {
  id: string;
  role?: string;
  email?: string;
  name?: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

/**
 * Legacy Better Auth session-cookie middleware. Kept for backwards
 * compatibility; new routes should use requireJwt / requireJwtRole.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    const user = session?.user as AuthenticatedUser | undefined;
    if (!user?.id) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ success: false, message: "Authentication required." });
  }
}

/**
 * Verifies a Bearer JWT and attaches the decoded identity to req.user.
 * Returns 401 when the token is missing, invalid, or expired.
 */
export async function requireJwt(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return;
  }

  try {
    const user = await verifyAccessToken(token);
    req.user = user;
    next();
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired token." });
  }
}

/**
 * Role guard for a route that already ran requireJwt.
 * Returns 401 if no user is attached and 403 if the role is not allowed.
 */
export function requireRole(role: string, message?: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user?.id) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }

    if (req.user.role !== role) {
      res.status(403).json({
        success: false,
        message: message ?? `${role.charAt(0).toUpperCase() + role.slice(1)} access required.`,
      });
      return;
    }

    next();
  };
}

/**
 * Role guard for JWT-protected routes. Pass one or more accepted roles.
 */
export function requireJwtRole(...roles: string[]) {
  const allowedRoles = roles.map((role) => role.toLowerCase());
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user?.id) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }

    const userRole = (req.user.role ?? "").toLowerCase();
    if (!allowedRoles.includes(userRole)) {
      const label =
        allowedRoles.length === 1
          ? `${allowedRoles[0].charAt(0).toUpperCase() + allowedRoles[0].slice(1)}`
          : allowedRoles.join(" or ");
      res.status(403).json({
        success: false,
        message: `${label} access required.`,
      });
      return;
    }

    next();
  };
}
