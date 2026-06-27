import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createMemoryStore } from "./store.js";

const port = Number(process.env["PORT"] ?? 8787);

async function main(): Promise<void> {
  let app;

  if (process.env["DATABASE_URL"]) {
    // Dynamically import PrismaClient and prisma-store so that the module is
    // only resolved when a real DB is configured. This keeps the test harness
    // (which uses the in-memory store) free of any Prisma runtime dependency.
    const { PrismaClient } = await import("@prisma/client");
    const { createPrismaStore } = await import("./prisma-store.js");
    const prisma = new PrismaClient();
    app = createApp(createPrismaStore(prisma));
    console.log("planfold-backend using Prisma/SQLite store");
  } else {
    app = createApp(createMemoryStore());
    console.log("planfold-backend using in-memory store (no DATABASE_URL)");
  }

  serve({ fetch: app.fetch, port }, () => {
    console.log(`planfold-backend listening on http://localhost:${port}`);
  });
}

main().catch((err: unknown) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
