# Plan 049: Add lint, format, and CI gates

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- package.json eslint.config.js .prettierrc.json .github/`
> If any lint/format/CI config was added since this plan was written,
> reconcile before proceeding.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none (but should land AFTER 040 so the first CI run isn't drowning in `*.tsbuildinfo` noise)
- **Category**: dx
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

The repo has a 155-test suite but no lint, no formatter, and no CI. Nothing
runs the tests on push, so regressions land silently. The intent was
clearly there — there's an orphaned `// eslint-disable-next-line no-console`
in `App.tsx:93` with no eslint config installed. Style drift is already
visible (hand-rolled `.menu` components alongside new Radix `@ui` ones).
A single GitHub Actions workflow running the existing `typecheck` + `test`,
plus a lenient ESLint flat config and Prettier, establishes the regression
gate the codebase is missing and gives every subsequent plan a clean
verification signal in CI.

## Current state

- `package.json:7-13` scripts: `dev`, `build`, `start`, `test`, `test:watch`, `typecheck`. No `lint`, no `format`.
- Globs for `.github/**`, `eslint.config.*`, `.eslintrc*`, `.prettierrc*`, `.editorconfig`, `husky/**` all return zero files (no CI, no lint, no format, no hooks).
- TypeScript ESLint stack: `typescript ^5.5.0` (`package.json:50`), so use the flat-config `typescript-eslint` v8.x line (requires ESLint 9.x flat config).
- `src/renderer/src/App.tsx:93` carries a stray `// eslint-disable-next-line no-console` (no eslint installed) — this is the tell.
- Node: `@types/node ^20.14.0` → target Node 20+ in CI.
- Existing tests pass (`npm test` → 155 pass). Any lint config must not break `npm test`.

## Commands you will need

| Purpose    | Command             | Expected on success |
| ---------- | ------------------- | ------------------- |
| Install    | `npm install`       | exit 0              |
| Typecheck  | `npm run typecheck` | exit 0              |
| Tests      | `npm test`          | all pass            |
| Lint (new) | `npm run lint`      | exit 0              |
| Build      | `npm run build`     | exit 0              |

## Scope

**In scope**:

- `package.json` — add `lint`, `lint:fix`, `format`, `format:check` scripts and the new devDependencies.
- `eslint.config.js` (create, flat config).
- `.prettierrc.json` (create).
- `.github/workflows/ci.yml` (create).
- `.gitignore` — ensure `.eslintcache` and any cache are ignored.
- Whitespace/format fixes that the formatter flags as safe (see Step 5). Keep this minimal.

**Out of scope**:

- Do NOT introduce strict lint rules that mass-rewrite logic. Seed LENIENT rules (warn, not error, for most things; turn OFF rules that would touch many files). The goal is a regression gate, not a style overhaul.
- Do NOT add commit hooks (husky/lefthook) in this plan — CI is the gate; hooks are a separate choice.
- Do NOT add `stylelint` or Tailwind-specific linting.
- Do NOT fix the orphaned `// eslint-disable` comment by enabling the rule — leave the comment (it becomes load-bearing once eslint is installed) or remove it only if the formatter does.
- Do NOT bump vitest/vite to clear DEPS-02 advisories (separate effort).

## Git workflow

- Branch: `advisor/049-lint-ci`
- Commit per logical unit: (1) add eslint/prettier configs + scripts, (2) add CI workflow, (3) any safe formatting commit. Conventional messages:
  - `chore: add eslint flat config and prettier`
  - `ci: add typecheck + test workflow`
- Do NOT push or open a PR unless instructed (but note: CI only runs once pushed to GitHub).

## Steps

### Step 1: Install the toolchain

Add as devDependencies (use current stable versions; the flat-config stack):

```
npm install --save-dev eslint @eslint/js typescript-eslint eslint-plugin-react eslint-plugin-react-hooks prettier
```

(If `eslint-plugin-react` / `react-hooks` pull a React 19 peer warning against React 18.3, use `--legacy-peer-deps` ONLY if the install otherwise fails, and report it. Prefer versions that support React 18.)

**Verify**: `npm install` exits 0; `npm run typecheck` and `npm test` still pass.

### Step 2: Create a LENIENT flat ESLint config

Create `eslint.config.js` at the repo root. Start permissive — the objective is a baseline gate, not a rewrite:

```js
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
  { ignores: ['out/', 'dist/', 'node_modules/', '.claude/', 'examples/', '*.tsbuildinfo'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: {
        window: 'readonly',
        document: 'readonly',
        localStorage: 'readonly',
        console: 'readonly'
      }
    },
    rules: {
      // Lenient baseline — warn, don't error, so CI stays green while we tighten over time.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ],
      'react/jsx-key': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-console': 'off'
    },
    settings: { react: { version: '18.3' } }
  }
)
```

Notes:

- `react-hooks/rules-of-hooks` and `react/jsx-key` as `error` are the high-value, low-noise rules worth enforcing from day one.
- Keep `no-explicit-any` and `exhaustive-deps` as `warn` so the first run doesn't flood.
- Ignore `.claude/` (agent worktrees/state) and `*.tsbuildinfo`.

**Verify**: `npx eslint .` runs and reports warnings only (no unhandled errors). If it errors on config shape, fix the config — do not weaken the two `error` rules.

### Step 3: Add Prettier

Create `.prettierrc.json`:

```json
{
  "semi": false,
  "singleQuote": true,
  "trailingComma": "none",
  "printWidth": 100,
  "tabWidth": 2
}
```

(These match the existing code style observed in the repo: no semicolons, single quotes, 2-space indent. `trailingComma: none` matches `src/shared/ipc.ts` etc. If a scan of the code shows trailing commas are actually used, set `"all"` instead — pick whichever produces the smallest diff.)

Add scripts to `package.json`:

```json
"lint": "eslint .",
"lint:fix": "eslint . --fix",
"format": "prettier --write .",
"format:check": "prettier --check ."
```

Add `.eslintcache` and to `.gitignore` (append).

**Verify**: `npm run lint` exits 0 (warnings allowed). `npm run format:check` may fail — that is expected before Step 5.

### Step 4: Add the CI workflow

Create `.github/workflows/ci.yml`:

```yaml
name: ci
on:
  push:
    branches: [main, master]
  pull_request:
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm test
      - run: npm run build
```

Notes:

- Use `npm ci` (the repo has `package-lock.json`).
- Electron install on Linux CI is fine for typecheck/test/build; `npm test` runs Vitest (jsdom, no Electron runtime needed). If `npm run build` needs Electron's binary and fails on CI due to download, add `ELECTRON_SKIP_BINARY_DOWNLOAD` handling or drop `build` from CI — but try it first.
- Do NOT gate on `format:check` in this first workflow (Step 5 may not reformat every file); add it in a follow-up once the tree is formatted.

**Verify**: the YAML is valid (`node -e "require('js-yaml').load(require('fs').readFileSync('.github/workflows/ci.yml','utf8'))"` if js-yaml is available, else eyeball). The workflow file exists at the right path.

### Step 5: Apply safe formatting fixes (minimal)

Run `npm run format`. Review the diff. If it touches a large number of files in ways that obscure blame, commit formatting separately with message `style: apply prettier formatting` and consider limiting to files not actively being edited. Do NOT hand-tweak logic during formatting.

Run `npm run lint:fix` for auto-fixable lint issues (e.g. unused imports). Review the diff; reject any auto-fix that changes behavior.

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test` → all pass.
- `npm run lint` → exit 0.
- `npm run format:check` → exit 0 (tree is now formatted).
- `npm run build` → exit 0.

### Step 6: Full verification

**Verify**: all five commands above exit 0.

## Done criteria

ALL must hold:

- [ ] `eslint.config.js`, `.prettierrc.json`, `.github/workflows/ci.yml` exist.
- [ ] `package.json` has `lint`, `lint:fix`, `format`, `format:check` scripts.
- [ ] `npm run lint` exits 0 (warnings allowed).
- [ ] `npm run typecheck`, `npm test`, `npm run build` all exit 0.
- [ ] `.eslintcache` is gitignored.
- [ ] CI workflow runs `npm ci`, `typecheck`, `lint`, `test`, `build`.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- Installing the ESLint flat-config stack requires ESLint 9 and that conflicts with another tool (report the conflict; do not downgrade to the legacy `.eslintrc` without checking).
- `npm run build` cannot run on Linux CI due to Electron binary download (report; drop `build` from the workflow and note it).
- Prettier reformats >40 files (report the scale; land formatting as a separate isolated commit so blame is preserved).
- `react-hooks/exhaustive-deps` flags the effect edited in Plan 043 — coordinate: that plan's `selectedPathRef` effect is intentionally minimal; if lint demands a dep that would change behavior, leave a scoped `// eslint-disable-next-line react-hooks/exhaustive-deps` with a comment, do not expand the dep array blindly.

## Maintenance notes

- The baseline is intentionally lenient. Over time, promote `warn` rules to `error` file-by-file (a good follow-up PR).
- When a new plan introduces code, run `npm run lint` locally — CI will enforce it.
- If commit hooks are added later, reuse these same scripts.
- Do not add `format:check` to CI until the whole tree is formatted (Step 5); a follow-up can tighten it.
