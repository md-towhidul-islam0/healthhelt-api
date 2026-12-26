import { SignJWT, jwtVerify } from "jose";

export interface JwtUserPayload {
  id: string;
  role: string;
  email?: string;
  name?: string;
}

export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN?.trim() || "1h";

// Must match the client's token signer (client/lib/api-server.ts).
// Set JWT_SECRET to the same value in both .env files for production use.
export const JWT_DEV_FALLBACK_SECRET = "healthhelp-dev-jwt-secret-change-me";

const jwtSecret =
  process.env.JWT_SECRET?.trim() || JWT_DEV_FALLBACK_SECRET;

const secretKey = new TextEncoder().encode(jwtSecret);

export async function signAccessToken(user: JwtUserPayload): Promise<string> {
  return new SignJWT({
    role: user.role || "patient",
    ...(user.email ? { email: user.email } : {}),
    ...(user.name ? { name: user.name } : {}),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(JWT_EXPIRES_IN)
    .sign(secretKey);
}

export async function verifyAccessToken(
  token: string
): Promise<JwtUserPayload> {
  const { payload } = await jwtVerify(token, secretKey, {
    algorithms: ["HS256"],
  });

  const id = typeof payload.sub === "string" ? payload.sub : "";
  if (!id) {
    throw new Error("Token subject is missing.");
  }

  return {
    id,
    role: typeof payload.role === "string" ? payload.role : "patient",
    email: typeof payload.email === "string" ? payload.email : undefined,
    name: typeof payload.name === "string" ? payload.name : undefined,
  };
}
