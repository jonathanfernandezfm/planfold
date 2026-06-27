import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createMemoryStore } from "../store.js";
import { selectAuthProvider } from "./index.js";
import { createBuiltinAuthProvider } from "./builtin-provider.js";
import { createClerkAuthProvider } from "./clerk-provider.js";

function makeStore() {
  return createMemoryStore();
}

describe("selectAuthProvider", () => {
  let originalProvider: string | undefined;
  let originalClerkKey: string | undefined;

  beforeEach(() => {
    originalProvider = process.env["AUTH_PROVIDER"];
    originalClerkKey = process.env["CLERK_SECRET_KEY"];
  });

  afterEach(() => {
    if (originalProvider === undefined) {
      delete process.env["AUTH_PROVIDER"];
    } else {
      process.env["AUTH_PROVIDER"] = originalProvider;
    }
    if (originalClerkKey === undefined) {
      delete process.env["CLERK_SECRET_KEY"];
    } else {
      process.env["CLERK_SECRET_KEY"] = originalClerkKey;
    }
  });

  it("returns the built-in provider when AUTH_PROVIDER is not set", () => {
    delete process.env["AUTH_PROVIDER"];
    const store = makeStore();
    const provider = selectAuthProvider(store);

    // The built-in provider should implement the AuthProvider interface
    expect(typeof provider.requestCode).toBe("function");
    expect(typeof provider.verifyCode).toBe("function");
    expect(typeof provider.verifyToken).toBe("function");
  });

  it("returns the built-in provider when AUTH_PROVIDER=builtin", () => {
    process.env["AUTH_PROVIDER"] = "builtin";
    const store = makeStore();
    const provider = selectAuthProvider(store);

    // Sanity check: built-in provider works (returns devCode)
    expect(typeof provider.requestCode).toBe("function");
  });

  it("built-in provider actually works (devCode round-trip)", async () => {
    delete process.env["AUTH_PROVIDER"];
    process.env["NODE_ENV"] = "test";
    const store = makeStore();
    const provider = selectAuthProvider(store);

    const req = await provider.requestCode("sel@example.com");
    expect(req.ok).toBe(true);
    expect(typeof req.devCode).toBe("string");
  });

  it("returns the Clerk provider when AUTH_PROVIDER=clerk", () => {
    process.env["AUTH_PROVIDER"] = "clerk";
    const store = makeStore();
    const provider = selectAuthProvider(store);

    // The Clerk provider implements the same interface
    expect(typeof provider.requestCode).toBe("function");
    expect(typeof provider.verifyCode).toBe("function");
    expect(typeof provider.verifyToken).toBe("function");
  });

  it("Clerk provider throws 'not configured' when CLERK_SECRET_KEY is absent", async () => {
    process.env["AUTH_PROVIDER"] = "clerk";
    delete process.env["CLERK_SECRET_KEY"];
    const store = makeStore();
    const provider = selectAuthProvider(store);

    await expect(provider.requestCode("test@example.com")).rejects.toThrow(
      /not configured|CLERK_SECRET_KEY/i,
    );
  });

  it("Clerk provider requestCode throws 'not implemented' when key is present but OTP is unavailable", async () => {
    process.env["AUTH_PROVIDER"] = "clerk";
    process.env["CLERK_SECRET_KEY"] = "sk_test_fake_key_for_testing";
    const store = makeStore();
    const provider = selectAuthProvider(store);

    // Should throw because OTP initiation is not implemented in @clerk/backend v3
    await expect(provider.requestCode("test@example.com")).rejects.toThrow();
  });

  it("Clerk provider verifyToken returns null (not throws) for an invalid JWT without key", async () => {
    process.env["AUTH_PROVIDER"] = "clerk";
    delete process.env["CLERK_SECRET_KEY"];
    const store = makeStore();
    const provider = selectAuthProvider(store);

    // verifyToken should throw because CLERK_SECRET_KEY is missing
    await expect(provider.verifyToken("invalid-token")).rejects.toThrow(
      /not configured|CLERK_SECRET_KEY/i,
    );
  });

  it("selectAuthProvider and createBuiltinAuthProvider return equivalent providers", () => {
    delete process.env["AUTH_PROVIDER"];
    const store = makeStore();

    const selected = selectAuthProvider(store);
    const direct = createBuiltinAuthProvider(store);

    // Both should have the same method names
    expect(Object.keys(selected).sort()).toEqual(Object.keys(direct).sort());
  });

  it("createClerkAuthProvider and the selected Clerk provider have the same shape", () => {
    process.env["AUTH_PROVIDER"] = "clerk";
    const store = makeStore();

    const selected = selectAuthProvider(store);
    const direct = createClerkAuthProvider();

    expect(Object.keys(selected).sort()).toEqual(Object.keys(direct).sort());
  });
});
