/**
 * Built-in auth provider — HMAC tokens + login-code storage via the Store.
 *
 * This is the DEFAULT provider (AUTH_PROVIDER=builtin or unset). It mirrors
 * the logic that previously lived inline in routes/auth.ts, moved behind the
 * AuthProvider interface so it can be swapped for a managed provider.
 *
 * Privacy posture: login codes are transient (TTL 10 min) and consumed on
 * successful verification. No codes are logged. The HMAC secret must be set
 * via PLANFOLD_TOKEN_SECRET in production.
 */

import {
  generateLoginCode,
  signToken,
  verifyToken as hmacVerifyToken,
  CODE_TTL_MS,
} from "../auth.js";
import type { Store } from "../store.js";
import type { AuthProvider } from "./provider.js";

export function createBuiltinAuthProvider(store: Store): AuthProvider {
  return {
    async requestCode(email) {
      const code = generateLoginCode();
      await store.setLoginCode(email, {
        code,
        expiresAt: Date.now() + CODE_TTL_MS,
      });

      const isProd = process.env["NODE_ENV"] === "production";
      return {
        ok: true,
        ...(isProd ? {} : { devCode: code }),
      };
    },

    async verifyCode(email, code) {
      const stored = await store.getLoginCode(email);
      if (!stored || stored.expiresAt < Date.now() || stored.code !== code) {
        return { ok: false };
      }

      // Upsert user and consume the code
      const user = await store.upsertUser(email);
      await store.deleteLoginCode(email);

      const token = signToken({
        sub: user.id,
        email: user.email,
        iat: Math.floor(Date.now() / 1000),
      });

      return {
        ok: true,
        token,
        user: { id: user.id, email: user.email },
      };
    },

    async verifyToken(token) {
      const payload = hmacVerifyToken(token);
      if (!payload) return null;

      const user = await store.findUserByEmail(payload.email);
      if (!user) return null;

      return { id: user.id, email: user.email };
    },
  };
}
