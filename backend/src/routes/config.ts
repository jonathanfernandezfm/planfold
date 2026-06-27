import { Hono } from "hono";
import { configData } from "../config-data.js";

const config = new Hono();

config.get("/", (c) => {
  return c.json(configData);
});

export default config;
