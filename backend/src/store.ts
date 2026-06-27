/**
 * Store interface and in-memory implementation.
 *
 * Privacy posture: the store holds ONLY what auth requires — a minimal user
 * record {id, email, createdAt} and transient login codes. No plan content,
 * no telemetry, no usage tracking, no subscription data is ever stored here.
 */

export interface User {
  id: string;
  email: string;
  createdAt: string;
}

export interface LoginCode {
  code: string;
  expiresAt: number; // ms since epoch
}

export interface FeedbackEntry {
  id: string;
  category: "bug" | "idea" | "other";
  message: string;
  contact?: string;
  appVersion?: string;
  createdAt: string;
}

export interface Store {
  // Users
  findUserByEmail(email: string): Promise<User | null>;
  upsertUser(email: string): Promise<User>;

  // Login codes
  setLoginCode(email: string, code: LoginCode): Promise<void>;
  getLoginCode(email: string): Promise<LoginCode | null>;
  deleteLoginCode(email: string): Promise<void>;

  // Feedback (in-memory log; production would persist to a DB)
  saveFeedback(entry: FeedbackEntry): Promise<void>;
}

export function createMemoryStore(): Store {
  const users = new Map<string, User>(); // keyed by email
  const codes = new Map<string, LoginCode>(); // keyed by email
  const feedback: FeedbackEntry[] = [];

  return {
    async findUserByEmail(email) {
      return users.get(email) ?? null;
    },

    async upsertUser(email) {
      const existing = users.get(email);
      if (existing) return existing;
      const user: User = {
        id: crypto.randomUUID(),
        email,
        createdAt: new Date().toISOString(),
      };
      users.set(email, user);
      return user;
    },

    async setLoginCode(email, code) {
      codes.set(email, code);
    },

    async getLoginCode(email) {
      return codes.get(email) ?? null;
    },

    async deleteLoginCode(email) {
      codes.delete(email);
    },

    async saveFeedback(entry) {
      feedback.push(entry);
    },
  };
}
