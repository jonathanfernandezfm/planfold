import { Hono } from "hono";
import type { Store, FeedbackEntry } from "../store.js";

const VALID_CATEGORIES = new Set<string>(["bug", "idea", "other"]);
const MAX_MESSAGE_LENGTH = 5000;

export function createFeedbackRouter(store: Store): Hono {
  const feedback = new Hono();

  /**
   * POST /feedback
   * Anonymous — no auth required. Stores feedback in the in-memory log.
   * Privacy posture: contact and appVersion are optional; no user identity
   * or plan content is stored.
   */
  feedback.post("/", async (c) => {
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;

    const category = body?.["category"];
    const message = body?.["message"];
    const contact = body?.["contact"];
    const appVersion = body?.["appVersion"];

    if (
      !body ||
      typeof category !== "string" ||
      !VALID_CATEGORIES.has(category) ||
      typeof message !== "string" ||
      message.trim().length === 0 ||
      message.length > MAX_MESSAGE_LENGTH
    ) {
      return c.json({ error: "invalid" }, 400);
    }

    const entry: FeedbackEntry = {
      id: crypto.randomUUID(),
      category: category as FeedbackEntry["category"],
      message: message.trim(),
      ...(typeof contact === "string" && contact.trim() ? { contact: contact.trim() } : {}),
      ...(typeof appVersion === "string" && appVersion.trim() ? { appVersion: appVersion.trim() } : {}),
      createdAt: new Date().toISOString(),
    };

    await store.saveFeedback(entry);

    return c.json({ ok: true, id: entry.id }, 202);
  });

  return feedback;
}
