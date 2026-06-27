/**
 * Static configuration defaults served by GET /config.
 *
 * Edit this file to update flags, announcements, or the minimum supported
 * app version without deploying new code (in a future deployment, this could
 * be backed by a DB or KV store). The shape must remain stable — client
 * plans 161-164 depend on it.
 */

export interface Announcement {
  id: string;
  title: string;
  body: string;
  level: "info" | "warn";
}

export interface ConfigData {
  flags: Record<string, boolean>;
  announcement: Announcement | null;
  minSupportedVersion: string | null;
}

export const configData: ConfigData = {
  flags: {
    // Example feature flags — set to true to enable in the client
    feedbackEnabled: true,
    changelogEnabled: true,
  },
  announcement: null,
  minSupportedVersion: null,
};
