import { jwtVerify, SignJWT } from "jose";

// a JWT is a small signed "pass": it says who you are, and the signature proves we issued it.
// the browser sends it with every request, so the api knows who's asking without a database lookup.

export interface AuthUser {
  id: number;
  name: string;
  role: "employee" | "admin";
}

const TOKEN_LIFETIME = "7d";
const DEV_FALLBACK = "dev-only-secret-do-not-use-in-production-0000";
let warned = false;

function secretKey() {
  let secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET must be set to at least 32 characters in production");
    }
    if (!warned) {
      console.warn("JWT_SECRET isn't set (or is too short). using an insecure dev-only secret.");
      warned = true;
    }
    secret = DEV_FALLBACK;
  }
  return new TextEncoder().encode(secret);
}

export async function createToken(user: AuthUser): Promise<string> {
  return new SignJWT({ name: user.name, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(TOKEN_LIFETIME)
    .sign(secretKey());
}

// the user inside a valid token, or null if it's expired, tampered with or not ours
export async function verifyToken(token: string): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    const id = Number(payload.sub);
    if (!Number.isSafeInteger(id) || (payload.role !== "employee" && payload.role !== "admin")) {
      return null;
    }
    return { id, name: String(payload.name ?? ""), role: payload.role };
  } catch {
    return null;
  }
}
