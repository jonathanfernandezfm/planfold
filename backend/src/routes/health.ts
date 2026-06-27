import { Hono } from "hono";

const VERSION = "0.1.0";

const health = new Hono();

health.get("/", (c) => {
  return c.json({ ok: true, name: "planfold-backend", version: VERSION });
});

export default health;
