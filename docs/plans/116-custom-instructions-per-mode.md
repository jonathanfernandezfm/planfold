---
status: done
---

# 116 — Separate custom instructions per create/revise/edit mode

## Summary

Splits the single `customInstructions` setting (added by plan 113) into three
independent fields — `createInstructions`, `reviseInstructions`, and
`editInstructions` — so users can provide different standing guidance per
generation mode. The wire field `GenerateRequest.customInstructions` is
unchanged; the renderer selects the right instruction string before sending.

## Files touched

| File | Change |
| ---- | ------ |
| `src/renderer/src/settings/useSettings.ts` | Replace `customInstructions: string` with three fields; add backward-compatible migration in `mergeSettings` |
| `src/renderer/src/components/settings/SettingsView.tsx` | Replace single textarea with three labelled textareas in `CustomInstructionsRow` |
| `src/renderer/src/App.tsx` | Pass `settings.createInstructions` on create, `settings.editInstructions` on edit, `settings.reviseInstructions` on the edit-to-revise fallback |
| `src/renderer/src/settings/useSettings.test.tsx` | Replace old `customInstructions` tests with per-mode field tests + migration coverage |
| `src/renderer/src/components/settings/SettingsView.test.tsx` | Add tests for three textareas and independent persistence |
| `docs/plans/116-custom-instructions-per-mode.md` | This file |
| `docs/plans/README.md` | Added status row |

## Design decisions

- **`GenerateRequest.customInstructions` unchanged** — the renderer picks which
  instruction to send based on the current generation mode; the main-process
  `buildPrompt` is a single chokepoint and receives whatever string is passed,
  unchanged. No mode-dispatch in main.
- **Migration in `mergeSettings`**: if a stored payload has the old
  `customInstructions` (non-empty) but none of the new fields, all three new
  fields are seeded with the old value. Once any new field is present in storage,
  the legacy field is ignored and each new field defaults to `''` independently.
- **Revise fallback path** (`App.tsx` done-effect): the edit-to-revise fallback
  (triggered when `resolveEdit` fails to apply patches) now also passes
  `settings.reviseInstructions`, closing a pre-existing gap where the fallback
  path sent no custom instructions at all.

## Verification

- `pnpm typecheck` — PASS
- `pnpm test` — PASS (496 tests, 80 test files)
- `pnpm build` — PASS
