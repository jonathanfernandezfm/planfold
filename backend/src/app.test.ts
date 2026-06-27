import { describe, it, expect, beforeEach } from "vitest";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createMemoryStore } from "./store.js";
import health from "./routes/health.js";
import { createAuthRouter } from "./routes/auth.js";
import config from "./routes/config.js";
import { createFeedbackRouter } from "./routes/feedback.js";
import changelog from "./routes/changelog.js";

/** Build a fresh app instance with a fresh store for each test. */
function makeApp(): Hono {
  const store = createMemoryStore();
  const app = new Hono();
  app.use("*", cors({ origin: "*", allowMethods: ["GET", "POST", "OPTIONS"] }));
  app.route("/health", health);
  app.route("/auth", createAuthRouter(store));
  app.route("/config", config);
  app.route("/feedback", createFeedbackRouter(store));
  app.route("/changelog", changelog);
  return app;
}

let app: Hono;

beforeEach(() => {
  app = makeApp();
});

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

describe("GET /health", () => {
  it("returns 200 with ok + name + version", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body["ok"]).toBe(true);
    expect(body["name"]).toBe("planfold-backend");
    expect(typeof body["version"]).toBe("string");
  });
});

// ---------------------------------------------------------------------------
// Auth — /auth/request
// ---------------------------------------------------------------------------

describe("POST /auth/request", () => {
  it("returns 200 with ok:true for a valid email", async () => {
    const res = await app.request("/auth/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@example.com" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body["ok"]).toBe(true);
  });

  it("includes devCode when NODE_ENV is not production", async () => {
    const original = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "test";
    try {
      const res = await app.request("/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "user@example.com" }),
      });
      const body = await res.json() as Record<string, unknown>;
      expect(typeof body["devCode"]).toBe("string");
      expect((body["devCode"] as string)).toMatch(/^\d{6}$/);
    } finally {
      process.env["NODE_ENV"] = original;
    }
  });

  it("does NOT include devCode in production", async () => {
    const original = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "production";
    try {
      const res = await app.request("/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "user@example.com" }),
      });
      const body = await res.json() as Record<string, unknown>;
      expect(body["devCode"]).toBeUndefined();
    } finally {
      process.env["NODE_ENV"] = original;
    }
  });

  it("returns 400 for an invalid email", async () => {
    const res = await app.request("/auth/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "notanemail" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as Record<string, unknown>;
    expect(body["error"]).toBe("invalid_email");
  });

  it("returns 400 for missing email", async () => {
    const res = await app.request("/auth/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Auth — /auth/verify
// ---------------------------------------------------------------------------

describe("POST /auth/verify", () => {
  it("returns 200 with token + user on correct code", async () => {
    // Request a code first (devCode)
    const reqRes = await app.request("/auth/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "verify@example.com" }),
    });
    const reqBody = await reqRes.json() as Record<string, unknown>;
    const devCode = reqBody["devCode"] as string;

    const res = await app.request("/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "verify@example.com", code: devCode }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(typeof body["token"]).toBe("string");
    expect((body["user"] as Record<string, unknown>)["email"]).toBe("verify@example.com");
  });

  it("returns 401 with invalid_code for wrong code", async () => {
    await app.request("/auth/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "wrong@example.com" }),
    });

    const res = await app.request("/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "wrong@example.com", code: "000000" }),
    });
    expect(res.status).toBe(401);
    const body = await res.json() as Record<string, unknown>;
    expect(body["error"]).toBe("invalid_code");
  });

  it("returns 401 when no code has been requested", async () => {
    const res = await app.request("/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody@example.com", code: "123456" }),
    });
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// Auth — /auth/me
// ---------------------------------------------------------------------------

describe("GET /auth/me", () => {
  async function getTokenForEmail(testApp: Hono, email: string): Promise<string> {
    const reqRes = await testApp.request("/auth/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const reqBody = await reqRes.json() as Record<string, unknown>;
    const devCode = reqBody["devCode"] as string;

    const verRes = await testApp.request("/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code: devCode }),
    });
    const verBody = await verRes.json() as Record<string, unknown>;
    return verBody["token"] as string;
  }

  it("returns 200 with user for a valid token", async () => {
    const token = await getTokenForEmail(app, "me@example.com");
    const res = await app.request("/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect((body["user"] as Record<string, unknown>)["email"]).toBe("me@example.com");
  });

  it("returns 401 with no Authorization header", async () => {
    const res = await app.request("/auth/me");
    expect(res.status).toBe(401);
    const body = await res.json() as Record<string, unknown>;
    expect(body["error"]).toBe("unauthorized");
  });

  it("returns 401 for an invalid token", async () => {
    const res = await app.request("/auth/me", {
      headers: { Authorization: "Bearer invalidtoken" },
    });
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// Auth — /auth/logout
// ---------------------------------------------------------------------------

describe("POST /auth/logout", () => {
  it("returns 200 with ok:true", async () => {
    const res = await app.request("/auth/logout", { method: "POST" });
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body["ok"]).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

describe("GET /config", () => {
  it("returns 200 with flags, announcement, and minSupportedVersion", async () => {
    const res = await app.request("/config");
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(typeof body["flags"]).toBe("object");
    // announcement may be null
    expect("announcement" in body).toBe(true);
    expect("minSupportedVersion" in body).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------------

describe("POST /feedback", () => {
  it("returns 202 with id for a valid bug report", async () => {
    const res = await app.request("/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "bug", message: "Something broke." }),
    });
    expect(res.status).toBe(202);
    const body = await res.json() as Record<string, unknown>;
    expect(body["ok"]).toBe(true);
    expect(typeof body["id"]).toBe("string");
  });

  it("accepts optional contact and appVersion", async () => {
    const res = await app.request("/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "idea",
        message: "Would love a dark mode.",
        contact: "user@example.com",
        appVersion: "0.9.0",
      }),
    });
    expect(res.status).toBe(202);
  });

  it("returns 400 for an invalid category", async () => {
    const res = await app.request("/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "spam", message: "Hello." }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as Record<string, unknown>;
    expect(body["error"]).toBe("invalid");
  });

  it("returns 400 for an empty message", async () => {
    const res = await app.request("/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "other", message: "   " }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 for a message over 5000 chars", async () => {
    const res = await app.request("/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "other", message: "x".repeat(5001) }),
    });
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Changelog
// ---------------------------------------------------------------------------

describe("GET /changelog", () => {
  it("returns 200 with an entries array", async () => {
    const res = await app.request("/changelog");
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(Array.isArray(body["entries"])).toBe(true);
    expect((body["entries"] as unknown[]).length).toBeGreaterThan(0);
  });

  it("each entry has version, date, and notes array", async () => {
    const res = await app.request("/changelog");
    const body = await res.json() as { entries: Array<Record<string, unknown>> };
    for (const entry of body.entries) {
      expect(typeof entry["version"]).toBe("string");
      expect(typeof entry["date"]).toBe("string");
      expect(Array.isArray(entry["notes"])).toBe(true);
    }
  });
});
