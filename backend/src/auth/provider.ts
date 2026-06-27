/**
 * AuthProvider interface — abstracts the email→code (OTP) sign-in flow.
 *
 * Implementations:
 *  - BuiltinAuthProvider  (default): HMAC tokens + in-process code store (store.ts)
 *  - ClerkAuthProvider    (opt-in):  Clerk's email-code flow + session JWT verification
 *
 * Select via the AUTH_PROVIDER env var (default: "builtin").
 */

export interface AuthProvider {
  /**
   * Request an email sign-in code for the given address.
   * Returns { ok: true } on success.
   * In non-production environments the built-in provider also returns `devCode`
   * so the desktop client can complete sign-in without real email infrastructure.
   * Managed providers (Clerk) never return `devCode` — they send the email directly.
   */
  requestCode(email: string): Promise<{ ok: boolean; devCode?: string }>;

  /**
   * Verify an email sign-in code.
   * On success returns { ok: true, token, user }.
   * On failure returns { ok: false }.
   */
  verifyCode(
    email: string,
    code: string,
  ): Promise<{
    ok: boolean;
    token?: string;
    user?: { id: string; email: string };
  }>;

  /**
   * Verify an opaque token string (HMAC or Clerk session JWT).
   * Returns the user identity { id, email } on success, or null if the token
   * is invalid or expired.
   */
  verifyToken(token: string): Promise<{ id: string; email: string } | null>;
}
