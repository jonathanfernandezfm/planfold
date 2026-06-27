/**
 * Prisma-backed implementation of the Store interface.
 *
 * Uses a structural PrismaClientLike interface covering only the model
 * delegates we call, so unit tests can pass a plain stub object without
 * needing a real database or the generated Prisma client on the import path.
 *
 * Privacy posture: mirrors createMemoryStore — only minimal auth data
 * (id, email, createdAt) and transient login codes. No plan content stored.
 */

import type { Store, User, LoginCode, FeedbackEntry } from "./store.js";

// ---------------------------------------------------------------------------
// Structural interface — only the Prisma model delegates we use
// ---------------------------------------------------------------------------

export interface PrismaUserDelegate {
  findUnique(args: { where: { email: string } }): Promise<{ id: string; email: string; createdAt: Date } | null>;
  create(args: { data: { id: string; email: string } }): Promise<{ id: string; email: string; createdAt: Date }>;
}

export interface PrismaLoginCodeDelegate {
  upsert(args: {
    where: { email: string };
    create: { email: string; code: string; expiresAt: bigint };
    update: { code: string; expiresAt: bigint };
  }): Promise<{ email: string; code: string; expiresAt: bigint }>;
  findUnique(args: { where: { email: string } }): Promise<{ email: string; code: string; expiresAt: bigint } | null>;
  delete(args: { where: { email: string } }): Promise<{ email: string; code: string; expiresAt: bigint }>;
}

export interface PrismaFeedbackDelegate {
  create(args: {
    data: {
      id: string;
      category: string;
      message: string;
      contact?: string | null;
      appVersion?: string | null;
    };
  }): Promise<{ id: string }>;
}

/**
 * Minimal structural interface for Prisma client — covers only the model
 * delegates used by createPrismaStore. Satisfies both the generated
 * PrismaClient and plain stub objects used in tests.
 */
export interface PrismaClientLike {
  user: PrismaUserDelegate;
  loginCode: PrismaLoginCodeDelegate;
  feedback: PrismaFeedbackDelegate;
}

// ---------------------------------------------------------------------------
// Store implementation
// ---------------------------------------------------------------------------

export function createPrismaStore(client: PrismaClientLike): Store {
  return {
    async findUserByEmail(email: string): Promise<User | null> {
      const row = await client.user.findUnique({ where: { email } });
      if (!row) return null;
      return {
        id: row.id,
        email: row.email,
        createdAt: row.createdAt.toISOString(),
      };
    },

    async upsertUser(email: string): Promise<User> {
      const existing = await client.user.findUnique({ where: { email } });
      if (existing) {
        return {
          id: existing.id,
          email: existing.email,
          createdAt: existing.createdAt.toISOString(),
        };
      }
      const row = await client.user.create({
        data: {
          id: crypto.randomUUID(),
          email,
        },
      });
      return {
        id: row.id,
        email: row.email,
        createdAt: row.createdAt.toISOString(),
      };
    },

    async setLoginCode(email: string, code: LoginCode): Promise<void> {
      await client.loginCode.upsert({
        where: { email },
        create: {
          email,
          code: code.code,
          expiresAt: BigInt(code.expiresAt),
        },
        update: {
          code: code.code,
          expiresAt: BigInt(code.expiresAt),
        },
      });
    },

    async getLoginCode(email: string): Promise<LoginCode | null> {
      const row = await client.loginCode.findUnique({ where: { email } });
      if (!row) return null;
      return {
        code: row.code,
        expiresAt: Number(row.expiresAt),
      };
    },

    async deleteLoginCode(email: string): Promise<void> {
      try {
        await client.loginCode.delete({ where: { email } });
      } catch {
        // Swallow "record not found" — deleteLoginCode is idempotent
      }
    },

    async saveFeedback(entry: FeedbackEntry): Promise<void> {
      await client.feedback.create({
        data: {
          id: entry.id,
          category: entry.category,
          message: entry.message,
          contact: entry.contact ?? null,
          appVersion: entry.appVersion ?? null,
        },
      });
    },
  };
}
