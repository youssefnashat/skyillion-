import "server-only";
import crypto from "node:crypto";

function secret(): string {
  const s = process.env.APP_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET is not set");
  return "dev-only-secret";
}

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (s: string) => crypto.createHmac("sha256", secret()).update(s).digest("base64url");

/** Signed, tamper-proof payload (not encrypted). */
export function makeToken(payload: object): string {
  const body = b64(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

export function readToken<T>(token: unknown): T | null {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function hashIp(ip: string): string {
  return crypto.createHmac("sha256", secret()).update(`ip:${ip}`).digest("hex").slice(0, 32);
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isPlayerId = (s: unknown): s is string => typeof s === "string" && UUID.test(s);
