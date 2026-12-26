import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../../config/auth.js";
import { trainDatabase } from "../../config/db.js";
import {
  JWT_EXPIRES_IN,
  signAccessToken,
  type JwtUserPayload,
} from "../../config/jwt.js";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware.js";

interface SessionUser {
  id: string;
  role?: string | null;
  email?: string | null;
  name?: string | null;
  accountStatus?: string | null;
}

function toJwtUser(user: SessionUser): JwtUserPayload {
  return {
    id: String(user.id),
    role: user.role || "patient",
    email: user.email || undefined,
    name: user.name || undefined,
  };
}

function publicUser(user: SessionUser) {
  return {
    id: String(user.id),
    role: user.role || "patient",
    email: user.email || null,
    name: user.name || null,
  };
}

async function isAccountSuspended(userId: string): Promise<boolean> {
  try {
    const idFilters: Record<string, unknown>[] = [{ _id: userId }];
    if (ObjectId.isValid(userId)) {
      idFilters.unshift({ _id: new ObjectId(userId) });
    }
    const account = await trainDatabase
      .collection("user")
      .findOne(
        { $or: idFilters },
        { projection: { accountStatus: 1, isSuspended: 1 } }
      );
    return (
      account?.accountStatus === "suspended" || account?.isSuspended === true
    );
  } catch {
    return false;
  }
}

async function getSessionUser(req: Request): Promise<SessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    const user = session?.user as SessionUser | undefined;
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

/**
 * POST /api/auth/token
 * Exchanges a valid Better Auth session cookie for a signed JWT.
 */
const issueToken = async (req: Request, res: Response): Promise<void> => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({
      success: false,
      message: "A valid Better Auth session is required to issue a token.",
    });
    return;
  }

  if (await isAccountSuspended(String(user.id))) {
    res.status(403).json({ success: false, message: "Account is suspended." });
    return;
  }

  try {
    const token = await signAccessToken(toJwtUser(user));
    res.json({
      success: true,
      data: {
        token,
        tokenType: "Bearer",
        expiresIn: JWT_EXPIRES_IN,
        user: publicUser(user),
      },
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to issue access token.",
    });
  }
};

/**
 * POST /api/auth/login
 * Verifies email/password credentials through Better Auth and returns a JWT.
 */
const login = async (req: Request, res: Response): Promise<void> => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    res
      .status(400)
      .json({ success: false, message: "email and password are required." });
    return;
  }

  try {
    const result = await auth.api.signInEmail({
      body: { email, password },
    });
    const user = result.user as SessionUser;
    if (!user?.id) {
      res
        .status(401)
        .json({ success: false, message: "Invalid email or password." });
      return;
    }

    if (await isAccountSuspended(String(user.id))) {
      res.status(403).json({ success: false, message: "Account is suspended." });
      return;
    }

    const token = await signAccessToken(toJwtUser(user));
    res.json({
      success: true,
      data: {
        token,
        tokenType: "Bearer",
        expiresIn: JWT_EXPIRES_IN,
        user: publicUser(user),
      },
    });
  } catch {
    res
      .status(401)
      .json({ success: false, message: "Invalid email or password." });
  }
};

/**
 * GET /api/auth/me
 * Returns the identity decoded from a valid Bearer JWT.
 */
const me = (req: AuthenticatedRequest, res: Response): void => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return;
  }
  res.json({ success: true, data: { user: req.user } });
};

export default { issueToken, login, me };
