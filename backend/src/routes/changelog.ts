import { Hono } from "hono";
import { changelogEntries } from "../changelog-data.js";

const changelog = new Hono();

changelog.get("/", (c) => {
  return c.json({ entries: changelogEntries });
});

export default changelog;
