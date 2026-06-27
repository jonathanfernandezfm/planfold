/**
 * Auth provider selection.
 *
 * Reads AUTH_PROVIDER from the environment:
 *  - "clerk"   → Clerk email-code provider (requires CLERK_SECRET_KEY)
 *  - anything else / unset → built-in HMAC provider (default)
 *
 * Usage (in routes):
 *   import { selectAuthProvider } from "../auth/index.js";
 *   const provider = selectAuthProvider(store);
 */

export type { AuthProvider } from "./provider.js";
export { createBuiltinAuthProvider } from "./builtin-provider.js";
export { createClerkAuthProvider } from "./clerk-provider.js";

import type { Store } from "../store.js";
import type { AuthProvider } from "./provider.js";
import { createBuiltinAuthProvider } from "./builtin-provider.js";
import { createClerkAuthProvider } from "./clerk-provider.js";

export function selectAuthProvider(store: Store): AuthProvider {
  if (process.env["AUTH_PROVIDER"] === "clerk") {
    return createClerkAuthProvider();
  }
  return createBuiltinAuthProvider(store);
}
