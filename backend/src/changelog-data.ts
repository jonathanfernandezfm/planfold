/**
 * Static changelog entries served by GET /changelog.
 *
 * Add new entries at the top. The client renders them in order.
 * Shape: { version, date (YYYY-MM-DD), title?, notes: string[] }
 */

export interface ChangelogEntry {
  version: string;
  date: string;
  title?: string;
  notes: string[];
}

export const changelogEntries: ChangelogEntry[] = [
  {
    version: "0.9.0",
    date: "2026-06-27",
    title: "Multi-backend agent support",
    notes: [
      "Added Anthropic API backend — run generations in-process without the Claude CLI.",
      "Added Codex CLI and Codex API backends (OpenAI Responses API).",
      "New provider/model picker in Settings → Models & generation.",
      "Encrypted API key storage via Electron safeStorage.",
      "OpenCode CLI backend support.",
    ],
  },
  {
    version: "0.8.0",
    date: "2026-06-26",
    title: "Plan editing and UI overhaul",
    notes: [
      "Surgical targeted plan edits — composer now emits SEARCH/REPLACE diffs instead of regenerating the whole plan.",
      "Live markdown editing in prose blocks via Tiptap.",
      "Agent delivery fence — commentary stays in the thinking log; only the plan is saved.",
      "Quick-open palette (Cmd/Ctrl-K) for fast plan navigation.",
      "Seven new plan block types: callout, file-ref, code diff, criteria, questions, matrix, sequence diagram.",
      "Custom scrollbars and scrollbar-gutter stability.",
    ],
  },
  {
    version: "0.7.0",
    date: "2026-06-25",
    title: "Design system and component library",
    notes: [
      "Migrated all surfaces to Tailwind v4 utilities.",
      "Single source of truth for design tokens in global.css.",
      "SegmentedControl and SingleSelect Radix-based primitives.",
      "Replaced Unicode glyphs with Iconoir icon set.",
      "Frameless window with native overlay controls.",
      "Inline plan and folder rename with no layout shift.",
    ],
  },
];
