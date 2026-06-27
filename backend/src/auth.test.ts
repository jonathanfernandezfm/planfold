import { describe, it, expect } from "vitest";
import { signToken, verifyToken, generateLoginCode } from "./auth.js";

describe("generateLoginCode", () => {
  it("returns a 6-character string", () => {
    const code = generateLoginCode();
    expect(code).toHaveLength(6);
  });

  it("returns only numeric characters", () => {
    for (let i = 0; i < 20; i++) {
      expect(generateLoginCode()).toMatch(/^\d{6}$/);
    }
  });

  it("pads with leading zeros when needed", () => {
    // All generated codes must be exactly 6 chars regardless of numeric value
    for (let i = 0; i < 50; i++) {
      const code = generateLoginCode();
      expect(code.length).toBe(6);
    }
  });
});

describe("signToken / verifyToken round-trip", () => {
  const payload = {
    sub: "user-123",
    email: "test@example.com",
    iat: Math.floor(Date.now() / 1000),
  };

  it("signs and verifies a token", () => {
    const token = signToken(payload);
    const result = verifyToken(token);
    expect(result).not.toBeNull();
    expect(result?.sub).toBe(payload.sub);
    expect(result?.email).toBe(payload.email);
    expect(result?.iat).toBe(payload.iat);
  });

  it("returns null for a tampered payload", () => {
    const token = signToken(payload);
    const [encodedPayload, sig] = token.split(".");
    // Tamper the payload
    const tamperedPayload = Buffer.from(
      JSON.stringify({ ...payload, email: "evil@example.com" }),
      "utf8"
    )
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const tampered = `${tamperedPayload}.${sig}`;
    expect(verifyToken(tampered)).toBeNull();
  });

  it("returns null for a tampered signature", () => {
    const token = signToken(payload);
    const [encodedPayload] = token.split(".");
    const tampered = `${encodedPayload}.invalidsignature`;
    expect(verifyToken(tampered)).toBeNull();
  });

  it("returns null for a completely invalid token", () => {
    expect(verifyToken("not.a.valid.token")).toBeNull();
    expect(verifyToken("")).toBeNull();
    expect(verifyToken("nodot")).toBeNull();
  });

  it("returns null when token has wrong number of parts", () => {
    expect(verifyToken("a.b.c")).toBeNull();
  });
});
