import { Hono } from "hono";
import { cors } from "hono/cors";
import { createMemoryStore } from "./store.js";
import health from "./routes/health.js";
import { createAuthRouter } from "./routes/auth.js";
import config from "./routes/config.js";
import { createFeedbackRouter } from "./routes/feedback.js";
import changelog from "./routes/changelog.js";

const store = createMemoryStore();

export const app = new Hono();

// Permissive CORS — the client is a packaged Electron app, not a browser origin
app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);

app.route("/health", health);
app.route("/auth", createAuthRouter(store));
app.route("/config", config);
app.route("/feedback", createFeedbackRouter(store));
app.route("/changelog", changelog);
