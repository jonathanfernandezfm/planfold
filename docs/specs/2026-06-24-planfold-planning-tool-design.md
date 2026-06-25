# Planfold — Design Spec

> **Status:** draft for review · **Date:** 2026-06-24 · **Name:** _Planfold_ (working placeholder, trivially renameable)

## 1. Summary

Planfold is a **local-first desktop app for developers** that makes AI-assisted _planning_ a pleasure instead of a chore. You describe a task; a planning agent drafts an implementation plan that **streams into a beautiful, readable renderer**; you **shape it through inline decision-forks** and select-text→ask edits; it is saved as a portable `.md` file in a local vault with a status field, ready to hand to your coding agent (Conductor / a CLI command) to execute.

The product fills the one part of the new AI dev workflow that has no good tooling: **the planning phase**. Generating code is fast now; writing a _good plan you actually want to read and trust_ is the bottleneck. Planfold owns that moment.

**It does not execute code.** Execution stays a one-command handoff to the user's existing orchestrator (Conductor). Planfold orchestrates _planning_ agents (scope → analyze → draft → shape), not implementation agents.

## 2. Goals & non-goals

**Goals**

- A planning surface that is genuinely _pleasant to read_ — real typography, structure, rhythm — not a wall of text to decode.
- **Inline shaping**: resolve decisions by picking from options at forks, select text → ask the model, target a paragraph → rewrite (AI or by hand).
- **Live-agent transparency**: as the plan drafts, show what the agent reads, which skills/tools it calls, and how it reasons — inline at the write head.
- **Local-first vault**: plans are real `.md` files in a folder on disk, organizable like an Obsidian vault, editable by both the user and agents.
- **Multi-model planning orchestration**: use local `claude` / `codex` CLIs _and_ provider APIs, configurable.
- **Portability**: the plan is plain-enough markdown to remain legible and useful in any editor, and to be consumed by a product engineer, not just a machine.

**Non-goals (v1 — explicitly deferred)**

- Executing / implementing code, running the dev loop, or managing PRs.
- Cloud hosting, accounts, real-time multiplayer, mobile.
- Enforced plan templates (no mandatory ACs / security sections). Plans are development-orchestration-focused and _versatile_.
- Deep third-party integrations (Linear / Jira / Notion / knowledge bases) — roadmap, not v1.

## 3. User & primary workflow

**Who:** a developer who works with AI coding agents (Claude Code / Codex / Cursor).

**Today's flow (the pain):** create a plan with a skill (`superpowers`, `/improve`) → answer questions, re-read, re-prompt → land a finalized `.md` → hand it to another agent to implement. The _executing_ part is already a one-command affair; the _planning_ part is clumsy, text-heavy, and has no dedicated UX. Planfold replaces the first part.

**Planfold flow:**

1. **Start a plan** — pick context (repo / branch / sources) and describe the task.
2. **Watch it draft** — a planning agent streams the plan into the renderer with the live activity card showing its work.
3. **Shape it** — resolve forks by selecting approaches; select-text→ask to refine; edit by hand; reconsider any resolved fork.
4. **Save & status** — autosaved as a versioned `.md` with a status field, filed in the vault.
5. **Hand off** — copy the file path / the execution command for Conductor. Done.

## 4. Domain model

| Concept             | Definition                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vault**           | A folder on disk containing all plans/docs as `.md` files (+ optional subfolders). The single source of truth.                                 |
| **Plan**            | A markdown file (a documented superset) with YAML frontmatter + a body of prose and custom blocks.                                             |
| **Fork**            | A decision block: a question, 2–3 options, the selected one, and a one-line rationale. Lives in the markdown.                                  |
| **Status**          | `todo` / `doing` / `done` (extensible). Stored in frontmatter; readable _and writable_ by both the user and agents.                            |
| **Source of truth** | Attached context: a repo, a file, a link, a pasted doc. Informs drafting; recorded as provenance.                                              |
| **Planning agent**  | An LLM run (local CLI or provider API) that scopes, analyzes, drafts, or edits a plan, emitting a normalized stream of text + activity events. |
| **Version**         | A snapshot of a plan taken on meaningful iterations, for history and diffing.                                                                  |

## 5. The plan format (the keystone)

Everything hinges on a consistent markdown superset: the renderer renders it, agents emit and update it, status lives in it. Design constraints: (a) remain **valid, legible markdown** in any external editor; (b) be **deterministically parseable** into custom React components; (c) be **reliably writable by an agent** given a short documented schema.

**Decision: YAML frontmatter + container-directive blocks** (remark-directive `:::` style), _not_ MDX/JSX. Directives degrade gracefully to readable text outside Planfold and are far easier for an agent to emit correctly than JSX.

```markdown
---
status: doing
version: 4
repo: valannia/portal
branch: feat/auth-context
sources: [auth/session.ts, 'https://…/VAL-128']
---

## Approach

Prose rendered with the reading typography…

:::fork{q="Where should auth state live?"}

- option(id=store) Store + selector — most flexible, more to test
- option(id=context, selected) Context + hook — simplest, SSR-friendly
- option(id=url) URL + loader — cleanest, big refactor now
  why: component tree is shallow and SSR is next on the roadmap
  :::

:::diagram{kind=flow}
Router root -> AuthProvider\* -> useAuth() -> Components
:::

- [x] Add AuthProvider + typed context
- [/] Write useAuth() + shim <!-- "/" = doing -->
- [ ] Migrate call-sites, delete singleton
```

A companion **agent contract** document (a system prompt fragment) ships with the app and documents this schema, the status vocabulary, and the read/update rules, so any backend produces consistent files. (Final directive grammar is a small follow-up doc — see Open Questions.)

## 6. Architecture

**Electron + React**, local-first. Electron is chosen over Tauri deliberately: the product's value _is_ rendering quality, and bundling Chromium guarantees pixel-identical, battle-tested rendering across Windows/macOS/Linux rather than depending on three different OS webviews. (Precedent: Obsidian, VS Code, Linear.)

**Main process (Node):**

- **Vault I/O & watching** — read/write `.md`, watch for external edits (chokidar), reconcile.
- **Versioning / git** — the vault is a git repo; meaningful iterations auto-commit, giving free history + diffs.
- **Agent orchestration** — the Agent Runner (below): spawn local CLIs or call provider APIs, stream events.
- **Repo/context ops** — clone from GitHub URL or register a local path; branch switching (simple-git).
- **Secrets** — API keys in OS keychain (Electron `safeStorage` / keytar). Renderer has `nodeIntegration: false`, `contextIsolation: true`; all privileged ops cross a typed IPC bridge.

**Renderer (React):** the surface designed in the mockups — vault tree, plan document renderer with custom blocks, shaping interactions, live-generation UI.

**Markdown pipeline:** `unified` / `remark` + `remark-directive` + custom directive handlers → React components. **Streaming** uses a _tolerant incremental parser_: partial/incomplete directives mid-stream render as plain text and "snap" into components once closed, so the document never flickers into a broken state.

**Agent Runner (the transparency engine).** A single abstraction with two adapter kinds, both normalizing to one event stream so the renderer is backend-agnostic:

- **CLI adapters** (`claude`, `codex`) — spawn the local CLI in streaming/JSON mode, parse its text deltas _and tool-use events_ (file reads, skill calls). Richest activity, uses the user's existing subscription/skills.
- **API adapters** (Anthropic, OpenAI) — Planfold runs its own minimal agent loop with a fixed toolset (`read_file`, `grep`, `list_dir`, `fetch_source`) and emits equivalent events.

Normalized event: `{ textDelta?, activity?: { type: read|grep|skill|think|fetch, detail }, sourceRefs?, done? }`. Text deltas stream into the renderer; `activity` feeds the inline **live activity card**; `sourceRefs` feed the **provenance gutter**.

**Data flow:** `Renderer (intent) → IPC → Agent Runner → (CLI | API) → normalized event stream → IPC → Renderer (streams tokens + activity, writes back to .md) → Vault (autosave + version commit) → Vault tree updates`.

## 7. Key components (renderer)

Each has one purpose and a clear interface:

- **VaultTree** — folders/plans, status on the right, search, new-plan. In: vault index. Out: open/move/status/archive events.
- **PlanDocument** — renders the plan-format AST. Composes: **ForkBlock** (select option → writes back to md), **DiagramBlock**, **TaskList** (status checkboxes), **SelectionToolbar** (select text → Ask AI / Rewrite / Comment), **ProvenanceGutter** (per-block "built from"), **InlineActivityCard** (reasoning + action trail at the write head), **DraftBar** (progress, model chip, pause/stop).
- **PlanGenerationController** — owns a streaming session: starts a run, consumes the event stream, applies deltas, manages pause/stop, triggers autosave/version.
- **NewPlanComposer** — task description + context attach (repo/branch/sources).
- **ModelConfig** — backends, models, keys, default selection.

## 8. Error handling

- **Agent/API failure** (network, auth, rate-limit): surfaced in the DraftBar with retry / switch-model; the partial plan is preserved (autosave + version), never lost.
- **Malformed directives**: renderer degrades to raw markdown for that block rather than crashing; a subtle "couldn't render" affordance.
- **External vault edits / conflicts**: file watcher detects, reconciles, snapshots a version before overwriting; surfaces a diff if divergent.
- **Missing CLI / unconfigured model**: clear setup prompt instead of a silent failure.
- **Mid-stream incomplete blocks**: tolerant parser holds them as text until closed.

## 9. Testing strategy

- **Unit** — plan-format parser/serializer **round-trip** stability (md→AST→md), directive handlers, status frontmatter read/write, the incremental/tolerant streaming parser.
- **Component** — fork selection writes correct md; SelectionToolbar actions; VaultTree status/move.
- **Integration** — Agent Runner adapters against a **mock streaming agent**; streaming render correctness; autosave + version commit.
- **E2E (later)** — full new-plan flow with a stubbed agent.
- TDD throughout, per the user's existing workflow.

## 10. v1 scope (the spine) vs roadmap

**v1 — the first implementation plan targets the magic, smallest end-to-end:**

- Electron + React shell; local vault (a folder); git-backed versioning.
- Open & render `.md` with the **beautiful renderer** + core custom blocks: **fork**, **task/status**, basic **diagram**.
- **One** planning backend (recommend: local `claude` CLI _or_ Anthropic API) generating a plan with **streaming + the inline live activity card** (activity may be coarse in v1).
- **Inline fork selection** writing back to the md; **select-text→ask** (basic).
- **Vault tree** with statuses; autosave + version.
- **Handoff**: copy file path / execution command.

> Even v1 is sizable; the implementation plan will likely be split into milestones — **(1) shell + vault + renderer**, **(2) agent streaming + live activity**, **(3) shaping interactions (forks, select-text)**.

**Roadmap (post-v1):** multi-model/multi-backend matrix; repo clone + branch UI + AI context exploration; deeper provenance; richer extended-markdown visuals; platform/source integrations (Linear/Jira/Notion/KBs); organize/archive polish; collaboration.

## 11. Open questions / risks

- **Name** — _Planfold_ is a placeholder.
- **Directive grammar** — finalize the `:::fork` / `:::diagram` syntax in a short companion format doc before implementation.
- **Streaming robustness** — the tolerant incremental parser is the riskiest single piece; prototype early.
- **v1 backend choice** — local CLI gives richer activity events "for free" (it already emits tool-use); raw API requires us to run the agent loop ourselves. This decision shapes milestone 2.
- **Security** — API-key storage and sandboxing agent file access to the selected repos/sources.

## 12. Reference

Validated UI mockups (open in a browser) live alongside this spec:

- `mockups/interaction-model.html` — why "inline decision forks" won as the core interaction.
- `mockups/plan-surface-v2.html` — the plan reading/shaping surface + vault tree.
- `mockups/live-generation.html` — the live-agent generation moment with inline activity + provenance.
