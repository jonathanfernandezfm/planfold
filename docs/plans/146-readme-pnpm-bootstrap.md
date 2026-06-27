# README pnpm Bootstrap Cleanup Implementation Plan

**Planned at:** `e25bc94`

**Date:** 2026-06-27

**Scope:** `README.md`, `docs/plans/README.md`, `docs/plans/146-readme-pnpm-bootstrap.md`

**For agentic workers:** keep this change docs-only. Do not touch source code,
runtime behavior, or any file outside the scope above.

**Goal:** bring the root README bootstrap instructions back in sync with the actual pnpm toolchain used by this repo.

**Architecture:** this is a documentation-only cleanup. The work is limited to correcting stale npm/package-lock language, making the bootstrap commands match the repo scripts, and keeping the plan index honest while the work is in flight. The repo already declares `pnpm@10.15.0` in `package.json`, so the README should describe pnpm as the supported entrypoint everywhere a newcomer sees install, dev, or script execution commands.

**Tech Stack:** Markdown, pnpm, Prettier.

---

### Task 1: Confirm the stale bootstrap wording and the target pnpm commands

**Files:**

- Read: `README.md`
- Read: `CLAUDE.md`
- Read: `package.json`
- Read: `docs/plans/README.md`

- [ ] **Step 1: Inspect the current bootstrap language**

Look for the root README lines that mention `npm`, `package-lock.json`, or any command examples that still imply npm is the primary tool.

- [ ] **Step 2: Confirm the toolchain source of truth**

Verify that `package.json` declares `packageManager: "pnpm@10.15.0"` and that `pnpm-lock.yaml` is the active lockfile.

- [ ] **Step 3: Capture the exact commands that should appear in README**

Use these as the bootstrap defaults:

```bash
pnpm install
pnpm dev
```

And make sure the scripts table clearly states that the listed commands are run with pnpm.

### Task 2: Mark plan 146 in progress in the plan index

**Files:**

- Modify: `docs/plans/README.md`

- [ ] **Step 1: Add the 146 row to the execution table**

Insert a new row for plan 146 with status `IN PROGRESS` and keep the rest of the table unchanged.

- [ ] **Step 2: Add a short dependency note if needed**

If a note helps readers understand why this plan is docs-only, add one brief sentence near the tooling or dependency notes section rather than rewriting surrounding rows.

### Task 3: Update the root README bootstrap docs

**Files:**

- Modify: `README.md`

- [ ] **Step 1: Replace npm/package-lock language**

Change the prerequisites copy so it names pnpm as the supported package manager and refers to `pnpm-lock.yaml` instead of `package-lock.json`.

- [ ] **Step 2: Update Getting started**

Replace:

```bash
npm install
npm run dev
```

with:

```bash
pnpm install
pnpm dev
```

- [ ] **Step 3: Reword the scripts table**

Keep the same script list, but make the commands clearly pnpm-driven, either by using `pnpm <script>` directly or by stating that the package scripts are run with pnpm.

- [ ] **Step 4: Keep prerequisites accurate**

Preserve the Node.js 20+ requirement and the `claude` CLI requirement. Do not introduce new toolchain requirements.

### Task 4: Verify formatting and diff hygiene

**Files:**

- Read/verify: `README.md`
- Read/verify: `docs/plans/146-readme-pnpm-bootstrap.md`
- Read/verify: `docs/plans/README.md`
- Read/verify: `CLAUDE.md`

- [ ] **Step 1: Run the primary formatting check**

Run:

```bash
pnpm format:check README.md CLAUDE.md docs/plans/146-readme-pnpm-bootstrap.md docs/plans/README.md
```

Expected: pass if the formatter supports those paths.

- [ ] **Step 2: Use the fallback only if needed**

If the primary check fails only because `docs/plans/README.md` already has unrelated formatting issues, run:

```bash
pnpm prettier --check README.md docs/plans/146-readme-pnpm-bootstrap.md
```

- [ ] **Step 3: Check for patch hygiene**

Run:

```bash
git diff --check
```

Expected: no whitespace or conflict-marker errors.

### Task 5: Close out the plan and publish the docs fix

**Files:**

- Modify: `docs/plans/README.md`
- Commit and push: branch `advisor/146-readme-pnpm-bootstrap`

- [ ] **Step 1: Flip the plan row to DONE**

After verification, update the 146 row in `docs/plans/README.md` from `IN PROGRESS` to `DONE`.

- [ ] **Step 2: Commit the docs-only change**

Use a conventional commit message such as:

```bash
git commit -m "docs: fix root README pnpm bootstrap"
```

- [ ] **Step 3: Push and open the PR**

Push the branch and open a PR against `main` with a concise body that names plan 146, summarizes the README bootstrap correction, and lists the verification commands that passed.

## Done Criteria

- Root `README.md` describes pnpm, not npm, for install and dev startup.
- The README prerequisites mention the active pnpm lockfile/toolchain correctly.
- The scripts table or surrounding text makes it unambiguous that commands are run with pnpm.
- `docs/plans/README.md` shows plan 146 as `DONE` after verification, with any dependency note kept short.
- Formatting and diff checks pass, or the fallback check is used exactly as described if the plan index has pre-existing formatting noise.
- The docs-only change is committed, pushed, and covered by a PR against `main`.
