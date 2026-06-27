import { Hono } from "hono";
import { generateLoginCode, signToken, verifyToken, CODE_TTL_MS } from "../auth.js";
import type { Store } from "../store.js";

/** Simple email validation — rejects clearly malformed addresses. */
function isValidEmail(email: unknown): email is string {
  if (typeof email !== "string") return false;
  // RFC 5322 simplified: local@domain.tld, no spaces, at least one dot in domain
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function createAuthRouter(store: Store): Hono {
  const auth = new Hono();

  /**
   * POST /auth/request
   * Generate a 6-digit login code for the email and store it with a 10-min TTL.
   * In non-production environments, the code is returned in the response (devCode)
   * so the desktop client can complete sign-in without real email infrastructure.
   */
  auth.post("/request", async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || !isValidEmail((body as Record<string, unknown>)["email"])) {
      return c.json({ error: "invalid_email" }, 400);
    }
    const email = (body as Record<string, unknown>)["email"] as string;

    const code = generateLoginCode();
    await store.setLoginCode(email, {
      code,
      expiresAt: Date.now() + CODE_TTL_MS,
    });

    const isProd = process.env["NODE_ENV"] === "production";
    return c.json({
      ok: true,
      ...(isProd ? {} : { devCode: code }),
    });
  });

  /**
   * POST /auth/verify
   * Verify the 6-digit code. On success: upsert the user, consume the code,
   * sign a token.
   */
  auth.post("/verify", async (c) => {
    const body = await c.req.json().catch(() => null);
    const email = (body as Record<string, unknown> | null)?.["email"];
    const code = (body as Record<string, unknown> | null)?.["code"];

    if (!isValidEmail(email) || typeof code !== "string") {
      return c.json({ error: "invalid_code" }, 401);
    }

    const stored = await store.getLoginCode(email);
    if (!stored || stored.expiresAt < Date.now() || stored.code !== code) {
      return c.json({ error: "invalid_code" }, 401);
    }

    // Upsert user and consume the code
    const user = await store.upsertUser(email);
    await store.deleteLoginCode(email);

    const token = signToken({ sub: user.id, email: user.email, iat: Math.floor(Date.now() / 1000) });

    return c.json({
      token,
      user: { id: user.id, email: user.email },
    });
  });

  /**
   * GET /auth/me
   * Validate the Bearer token and return the user identity.
   */
  auth.get("/me", async (c) => {
    const authorization = c.req.header("Authorization") ?? "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : null;

    if (!token) {
      return c.json({ error: "unauthorized" }, 401);
    }

    const payload = verifyToken(token);
    if (!payload) {
      return c.json({ error: "unauthorized" }, 401);
    }

    const user = await store.findUserByEmail(payload.email);
    if (!user) {
      return c.json({ error: "unauthorized" }, 401);
    }

    return c.json({ user: { id: user.id, email: user.email } });
  });

  /**
   * POST /auth/logout
   * Stateless — the client drops the token. Server-side nothing to do.
   */
  auth.post("/logout", (c) => {
    return c.json({ ok: true });
  });

  return auth;
}
