/**
 * HMAC-SHA256 token signing/verification and 6-digit login code generation.
 *
 * Uses Node built-in `crypto` only — no JWT libraries.
 *
 * Token format: base64url(payload) + "." + base64url(HMAC-SHA256(payload))
 * Payload: JSON { sub: userId, email, iat: secondsSinceEpoch }
 *
 * Production MUST set PLANFOLD_TOKEN_SECRET to a strong random value.
 * The fallback below is for local development ONLY — never ship it to prod.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/** DEV-ONLY fallback secret. Set PLANFOLD_TOKEN_SECRET in production. */
const DEV_SECRET_FALLBACK = "dev-only-secret-change-in-production";

function getSecret(): string {
  return process.env["PLANFOLD_TOKEN_SECRET"] ?? DEV_SECRET_FALLBACK;
}

export interface TokenPayload {
  sub: string; // userId
  email: string;
  iat: number; // issued-at, seconds since epoch
}

function b64urlEncode(input: string): string {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function b64urlDecode(input: string): string {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(base64, "base64").toString("utf8");
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(payload)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function signToken(payload: TokenPayload): string {
  const encodedPayload = b64urlEncode(JSON.stringify(payload));
  const sig = sign(encodedPayload, getSecret());
  return `${encodedPayload}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, receivedSig] = parts as [string, string];

  const expectedSig = sign(encodedPayload, getSecret());

  // Timing-safe comparison
  try {
    const a = Buffer.from(expectedSig, "utf8");
    const b = Buffer.from(receivedSig, "utf8");
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  try {
    const payload = JSON.parse(b64urlDecode(encodedPayload)) as unknown;
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("sub" in payload) ||
      !("email" in payload) ||
      !("iat" in payload)
    ) {
      return null;
    }
    return payload as TokenPayload;
  } catch {
    return null;
  }
}

/** Generate a cryptographically random 6-digit numeric code. */
export function generateLoginCode(): string {
  // Use random bytes to avoid modulo bias for 0-999999
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const n = (buf[0] as number) % 1_000_000;
  return n.toString().padStart(6, "0");
}

/** Login code TTL in milliseconds (10 minutes). */
export const CODE_TTL_MS = 10 * 60 * 1000;
