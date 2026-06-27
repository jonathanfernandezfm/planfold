/**
 * Clerk auth provider — delegates the email→code (OTP) sign-in flow to Clerk.
 *
 * IMPORTANT — implementation status:
 *
 * `@clerk/backend` v3 exposes a Backend SDK for verifying session JWTs and
 * managing users via the Clerk Dashboard API, but it does NOT expose the
 * email-code (OTP) sign-in initiation APIs at the Backend SDK level. Those
 * APIs (`/v1/client/sign_ins`) are part of Clerk's Frontend API and require
 * the Publishable Key + a per-user client context.
 *
 * What IS fully implemented here (using `@clerk/backend`):
 *  - `verifyToken`: verifies Clerk session JWTs via `verifyToken()` +
 *    `createClerkClient().users.getUser()` for user identity.
 *
 * What is STUBBED (throws "not implemented"):
 *  - `requestCode`: requires Clerk Frontend API calls, not covered by
 *    `@clerk/backend`. A production implementation would either:
 *    (a) Use Clerk's `@clerk/clerk-js` on a frontend that handles OTP, OR
 *    (b) Make direct HTTPS calls to Clerk's Frontend API with CLERK_PUBLISHABLE_KEY.
 *  - `verifyCode`: same reason as above.
 *
 * To wire up a production Clerk OTP flow, set:
 *   AUTH_PROVIDER=clerk
 *   CLERK_SECRET_KEY=sk_...          (required — for verifyToken + user lookup)
 *   CLERK_PUBLISHABLE_KEY=pk_...     (required — for Frontend API OTP calls)
 *
 * Required env vars:
 *   CLERK_SECRET_KEY   — Clerk secret key (starts with sk_live_ or sk_test_)
 */

import { createClerkClient, verifyToken as clerkVerifyToken } from "@clerk/backend";
import type { AuthProvider } from "./provider.js";

function getSecretKey(): string {
  const key = process.env["CLERK_SECRET_KEY"];
  if (!key) {
    throw new Error(
      "Clerk auth provider not configured: CLERK_SECRET_KEY is not set. " +
        "Set CLERK_SECRET_KEY in your environment or switch to AUTH_PROVIDER=builtin.",
    );
  }
  return key;
}

export function createClerkAuthProvider(): AuthProvider {
  return {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async requestCode(_email: string) {
      // Guard: fail early with a clear message if the key is absent.
      getSecretKey();

      // STUB: email-code (OTP) sign-in initiation is not available in
      // @clerk/backend v3. See module-level comment for details.
      throw new Error(
        "Clerk email-code sign-in is not yet implemented in the backend provider. " +
          "The @clerk/backend SDK does not expose the OTP initiation API. " +
          "Use AUTH_PROVIDER=builtin or implement via Clerk's Frontend API.",
      );
    },

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async verifyCode(_email: string, _code: string) {
      // Guard: fail early with a clear message if the key is absent.
      getSecretKey();

      // STUB: email-code verification is not available in @clerk/backend v3.
      // See module-level comment for details.
      throw new Error(
        "Clerk email-code verification is not yet implemented in the backend provider. " +
          "The @clerk/backend SDK does not expose the OTP verification API. " +
          "Use AUTH_PROVIDER=builtin or implement via Clerk's Frontend API.",
      );
    },

    async verifyToken(token: string) {
      const secretKey = getSecretKey();

      try {
        // Verify the Clerk session JWT. This is the fully-implemented path:
        // @clerk/backend's verifyToken validates the JWT signature + expiry.
        const payload = await clerkVerifyToken(token, { secretKey });
        if (!payload || !payload.sub) return null;

        // Look up the user to get their email address.
        const clerk = createClerkClient({ secretKey });
        const user = await clerk.users.getUser(payload.sub);

        const primaryEmail = user.emailAddresses.find(
          (e) => e.id === user.primaryEmailAddressId,
        );
        if (!primaryEmail) return null;

        return { id: user.id, email: primaryEmail.emailAddress };
      } catch {
        return null;
      }
    },
  };
}
