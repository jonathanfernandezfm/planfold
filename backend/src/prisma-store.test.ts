/**
 * Unit tests for createPrismaStore.
 *
 * These tests use a plain in-memory stub implementing PrismaClientLike — no
 * real database, no Prisma runtime, just fast synchronous Maps/arrays.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { createPrismaStore } from "./prisma-store.js";
import type { PrismaClientLike, PrismaUserDelegate, PrismaLoginCodeDelegate, PrismaFeedbackDelegate } from "./prisma-store.js";

// ---------------------------------------------------------------------------
// In-memory stub implementing PrismaClientLike
// ---------------------------------------------------------------------------

type UserRow = { id: string; email: string; createdAt: Date };
type LoginCodeRow = { email: string; code: string; expiresAt: bigint };
type FeedbackRow = { id: string; category: string; message: string; contact: string | null; appVersion: string | null };

function makeStub(): PrismaClientLike & {
  _users: Map<string, UserRow>;
  _codes: Map<string, LoginCodeRow>;
  _feedback: FeedbackRow[];
} {
  const _users = new Map<string, UserRow>();
  const _codes = new Map<string, LoginCodeRow>();
  const _feedback: FeedbackRow[] = [];

  const user: PrismaUserDelegate = {
    async findUnique({ where }: { where: { email: string } }) {
      return _users.get(where.email) ?? null;
    },
    async create({ data }: { data: { id: string; email: string } }) {
      const row: UserRow = { id: data.id, email: data.email, createdAt: new Date() };
      _users.set(data.email, row);
      return row;
    },
  };

  const loginCode: PrismaLoginCodeDelegate = {
    async upsert({ where, create, update }: {
      where: { email: string };
      create: { email: string; code: string; expiresAt: bigint };
      update: { code: string; expiresAt: bigint };
    }) {
      const existing = _codes.get(where.email);
      if (existing) {
        existing.code = update.code;
        existing.expiresAt = update.expiresAt;
        return existing;
      }
      const row: LoginCodeRow = { email: create.email, code: create.code, expiresAt: create.expiresAt };
      _codes.set(create.email, row);
      return row;
    },
    async findUnique({ where }: { where: { email: string } }) {
      return _codes.get(where.email) ?? null;
    },
    async delete({ where }: { where: { email: string } }) {
      const row = _codes.get(where.email);
      if (!row) throw new Error("Record not found");
      _codes.delete(where.email);
      return row;
    },
  };

  const feedback: PrismaFeedbackDelegate = {
    async create({ data }: {
      data: {
        id: string;
        category: string;
        message: string;
        contact?: string | null;
        appVersion?: string | null;
      };
    }) {
      const row: FeedbackRow = {
        id: data.id,
        category: data.category,
        message: data.message,
        contact: data.contact ?? null,
        appVersion: data.appVersion ?? null,
      };
      _feedback.push(row);
      return { id: row.id };
    },
  };

  return { user, loginCode, feedback, _users, _codes, _feedback };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("createPrismaStore", () => {
  let stub: ReturnType<typeof makeStub>;

  beforeEach(() => {
    stub = makeStub();
  });

  // -------------------------------------------------------------------------
  // Users
  // -------------------------------------------------------------------------

  describe("upsertUser", () => {
    it("creates a user with an id for a new email", async () => {
      const store = createPrismaStore(stub);
      const user = await store.upsertUser("alice@example.com");
      expect(user.email).toBe("alice@example.com");
      expect(typeof user.id).toBe("string");
      expect(user.id.length).toBeGreaterThan(0);
    });

    it("is idempotent — returns the same user on repeated calls", async () => {
      const store = createPrismaStore(stub);
      const first = await store.upsertUser("bob@example.com");
      const second = await store.upsertUser("bob@example.com");
      expect(second.id).toBe(first.id);
      expect(second.email).toBe(first.email);
    });

    it("returns a valid ISO-8601 createdAt string", async () => {
      const store = createPrismaStore(stub);
      const user = await store.upsertUser("carol@example.com");
      expect(() => new Date(user.createdAt)).not.toThrow();
      expect(new Date(user.createdAt).toISOString()).toBe(user.createdAt);
    });
  });

  describe("findUserByEmail", () => {
    it("returns null when user does not exist", async () => {
      const store = createPrismaStore(stub);
      const result = await store.findUserByEmail("nobody@example.com");
      expect(result).toBeNull();
    });

    it("returns the user after upsert", async () => {
      const store = createPrismaStore(stub);
      await store.upsertUser("dave@example.com");
      const found = await store.findUserByEmail("dave@example.com");
      expect(found).not.toBeNull();
      expect(found!.email).toBe("dave@example.com");
    });
  });

  // -------------------------------------------------------------------------
  // Login codes
  // -------------------------------------------------------------------------

  describe("setLoginCode / getLoginCode / deleteLoginCode", () => {
    it("round-trips a login code", async () => {
      const store = createPrismaStore(stub);
      const expiresAt = Date.now() + 10 * 60 * 1000;
      await store.setLoginCode("eve@example.com", { code: "123456", expiresAt });
      const retrieved = await store.getLoginCode("eve@example.com");
      expect(retrieved).not.toBeNull();
      expect(retrieved!.code).toBe("123456");
      expect(retrieved!.expiresAt).toBe(expiresAt);
    });

    it("preserves exact BigInt ↔ number conversion for expiresAt", async () => {
      const store = createPrismaStore(stub);
      // Use a large number to ensure BigInt conversion is exercised
      const expiresAt = 1_700_000_000_000;
      await store.setLoginCode("frank@example.com", { code: "654321", expiresAt });
      const retrieved = await store.getLoginCode("frank@example.com");
      expect(retrieved!.expiresAt).toBe(expiresAt);
      expect(typeof retrieved!.expiresAt).toBe("number");
    });

    it("returns null when no code is set", async () => {
      const store = createPrismaStore(stub);
      const result = await store.getLoginCode("ghost@example.com");
      expect(result).toBeNull();
    });

    it("upserts — updating the code for an existing email", async () => {
      const store = createPrismaStore(stub);
      const t1 = Date.now() + 600_000;
      const t2 = Date.now() + 900_000;
      await store.setLoginCode("heidi@example.com", { code: "111111", expiresAt: t1 });
      await store.setLoginCode("heidi@example.com", { code: "222222", expiresAt: t2 });
      const retrieved = await store.getLoginCode("heidi@example.com");
      expect(retrieved!.code).toBe("222222");
      expect(retrieved!.expiresAt).toBe(t2);
    });

    it("deleteLoginCode removes the code", async () => {
      const store = createPrismaStore(stub);
      await store.setLoginCode("ivan@example.com", { code: "999999", expiresAt: Date.now() + 60_000 });
      await store.deleteLoginCode("ivan@example.com");
      const result = await store.getLoginCode("ivan@example.com");
      expect(result).toBeNull();
    });

    it("deleteLoginCode is idempotent — does not throw when code is absent", async () => {
      const store = createPrismaStore(stub);
      await expect(store.deleteLoginCode("nobody@example.com")).resolves.not.toThrow();
    });
  });

  // -------------------------------------------------------------------------
  // Feedback
  // -------------------------------------------------------------------------

  describe("saveFeedback", () => {
    it("records a feedback entry in the stub", async () => {
      const store = createPrismaStore(stub);
      const entry = {
        id: "fb-001",
        category: "bug" as const,
        message: "Something is broken",
        createdAt: new Date().toISOString(),
      };
      await store.saveFeedback(entry);
      expect(stub._feedback).toHaveLength(1);
      expect(stub._feedback[0]!.id).toBe("fb-001");
      expect(stub._feedback[0]!.message).toBe("Something is broken");
    });

    it("records optional fields correctly", async () => {
      const store = createPrismaStore(stub);
      const entry = {
        id: "fb-002",
        category: "idea" as const,
        message: "Dark mode please",
        contact: "user@example.com",
        appVersion: "1.0.0",
        createdAt: new Date().toISOString(),
      };
      await store.saveFeedback(entry);
      expect(stub._feedback[0]!.contact).toBe("user@example.com");
      expect(stub._feedback[0]!.appVersion).toBe("1.0.0");
    });

    it("stores null for absent optional fields", async () => {
      const store = createPrismaStore(stub);
      const entry = {
        id: "fb-003",
        category: "other" as const,
        message: "General comment",
        createdAt: new Date().toISOString(),
      };
      await store.saveFeedback(entry);
      expect(stub._feedback[0]!.contact).toBeNull();
      expect(stub._feedback[0]!.appVersion).toBeNull();
    });
  });
});
