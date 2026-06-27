import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createMemoryStore } from "../store.js";
import { createBuiltinAuthProvider } from "./builtin-provider.js";

function makeProvider() {
  const store = createMemoryStore();
  const provider = createBuiltinAuthProvider(store);
  return { store, provider };
}

// ---------------------------------------------------------------------------
// requestCode
// ---------------------------------------------------------------------------

describe("createBuiltinAuthProvider — requestCode", () => {
  let originalEnv: string | undefined;

  beforeEach(() => {
    originalEnv = process.env["NODE_ENV"];
  });

  afterEach(() => {
    process.env["NODE_ENV"] = originalEnv;
  });

  it("returns ok:true and devCode in non-production (NODE_ENV=test)", async () => {
    process.env["NODE_ENV"] = "test";
    const { provider } = makeProvider();
    const result = await provider.requestCode("user@example.com");

    expect(result.ok).toBe(true);
    expect(typeof result.devCode).toBe("string");
    expect(result.devCode).toMatch(/^\d{6}$/);
  });

  it("returns ok:true WITHOUT devCode in production", async () => {
    process.env["NODE_ENV"] = "production";
    const { provider } = makeProvider();
    const result = await provider.requestCode("user@example.com");

    expect(result.ok).toBe(true);
    expect(result.devCode).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// verifyCode
// ---------------------------------------------------------------------------

describe("createBuiltinAuthProvider — verifyCode", () => {
  let originalEnv: string | undefined;

  beforeEach(() => {
    originalEnv = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "test"; // ensure devCode is returned
  });

  afterEach(() => {
    process.env["NODE_ENV"] = originalEnv;
  });

  it("verifies a correct code and returns token + user", async () => {
    const { provider } = makeProvider();
    const req = await provider.requestCode("verify@example.com");
    const code = req.devCode!;

    const result = await provider.verifyCode("verify@example.com", code);

    expect(result.ok).toBe(true);
    expect(typeof result.token).toBe("string");
    expect(result.user?.email).toBe("verify@example.com");
    expect(typeof result.user?.id).toBe("string");
  });

  it("returns ok:false for a wrong code", async () => {
    const { provider } = makeProvider();
    await provider.requestCode("wrong@example.com");

    const result = await provider.verifyCode("wrong@example.com", "000000");
    expect(result.ok).toBe(false);
    expect(result.token).toBeUndefined();
    expect(result.user).toBeUndefined();
  });

  it("returns ok:false when no code has been requested", async () => {
    const { provider } = makeProvider();
    const result = await provider.verifyCode("nobody@example.com", "123456");
    expect(result.ok).toBe(false);
  });

  it("returns ok:false for an expired code", async () => {
    const { store, provider } = makeProvider();

    // Plant a code that is already expired
    await store.setLoginCode("expired@example.com", {
      code: "999999",
      expiresAt: Date.now() - 1, // already past
    });

    const result = await provider.verifyCode("expired@example.com", "999999");
    expect(result.ok).toBe(false);
  });

  it("consumes the code so it cannot be used twice", async () => {
    const { provider } = makeProvider();
    const req = await provider.requestCode("once@example.com");
    const code = req.devCode!;

    const first = await provider.verifyCode("once@example.com", code);
    expect(first.ok).toBe(true);

    const second = await provider.verifyCode("once@example.com", code);
    expect(second.ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// verifyToken
// ---------------------------------------------------------------------------

describe("createBuiltinAuthProvider — verifyToken", () => {
  let originalEnv: string | undefined;

  beforeEach(() => {
    originalEnv = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "test";
  });

  afterEach(() => {
    process.env["NODE_ENV"] = originalEnv;
  });

  async function signIn(email: string) {
    const { provider } = makeProvider();
    const req = await provider.requestCode(email);
    const verify = await provider.verifyCode(email, req.devCode!);
    return { provider, token: verify.token! };
  }

  it("resolves a valid token to { id, email }", async () => {
    const { provider, token } = await signIn("me@example.com");
    const user = await provider.verifyToken(token);

    expect(user).not.toBeNull();
    expect(user?.email).toBe("me@example.com");
    expect(typeof user?.id).toBe("string");
  });

  it("returns null for an invalid token", async () => {
    const { provider } = makeProvider();
    const result = await provider.verifyToken("not-a-real-token");
    expect(result).toBeNull();
  });

  it("returns null for an empty string", async () => {
    const { provider } = makeProvider();
    const result = await provider.verifyToken("");
    expect(result).toBeNull();
  });
});
