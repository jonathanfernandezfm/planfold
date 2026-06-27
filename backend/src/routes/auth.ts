import { Hono } from "hono";
import type { Store } from "../store.js";
import { selectAuthProvider } from "../auth/index.js";

/** Simple email validation — rejects clearly malformed addresses. */
function isValidEmail(email: unknown): email is string {
  if (typeof email !== "string") return false;
  // RFC 5322 simplified: local@domain.tld, no spaces, at least one dot in domain
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function createAuthRouter(store: Store): Hono {
  const auth = new Hono();
  const provider = selectAuthProvider(store);

  /**
   * POST /auth/request
   * Generate a sign-in code for the email and deliver it.
   * In non-production environments the built-in provider returns `devCode`
   * so the desktop client can complete sign-in without real email infrastructure.
   * Managed providers (Clerk) send the email themselves and never return devCode.
   */
  auth.post("/request", async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || !isValidEmail((body as Record<string, unknown>)["email"])) {
      return c.json({ error: "invalid_email" }, 400);
    }
    const email = (body as Record<string, unknown>)["email"] as string;

    const result = await provider.requestCode(email);
    return c.json({
      ok: result.ok,
      ...(result.devCode !== undefined ? { devCode: result.devCode } : {}),
    });
  });

  /**
   * POST /auth/verify
   * Verify the sign-in code. On success: returns a token and user identity.
   */
  auth.post("/verify", async (c) => {
    const body = await c.req.json().catch(() => null);
    const email = (body as Record<string, unknown> | null)?.["email"];
    const code = (body as Record<string, unknown> | null)?.["code"];

    if (!isValidEmail(email) || typeof code !== "string") {
      return c.json({ error: "invalid_code" }, 401);
    }

    const result = await provider.verifyCode(email, code);
    if (!result.ok || !result.token || !result.user) {
      return c.json({ error: "invalid_code" }, 401);
    }

    return c.json({
      token: result.token,
      user: { id: result.user.id, email: result.user.email },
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

    const user = await provider.verifyToken(token);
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
