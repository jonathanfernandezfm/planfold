# Plan 181 — Feedback dialog cohesion

**Planned against commit `4a30d3b`.**
Priority: P3 | Effort: S | Status: DONE

---

## Problem

`FeedbackDialog.tsx` was hand-rolled and visually diverges from the rest of the
app. Specifically:

- **Buttons** — three bespoke `<button>` elements styled with `rounded-lg`,
  `bg-accent`, `border border-line bg-transparent`, etc. The app has a shared
  `Button` component (`@ui`) with `rounded-full` pill shape and `cva` variants
  (`primary`/`ghost`).
- **Form inputs** — `<select>`, `<textarea>`, and `<input>` use `bg-card`,
  `rounded-lg`, `focus-visible:ring-ring`, and `placeholder:text-ink-muted`.
  Every other input in the app (`SettingsView`, `QuickOpen`) uses `bg-code`,
  `rounded-[9px]`, `focus-visible:ring-accent`, `placeholder:text-ink-soft`,
  and `outline-none` (not `focus-visible:outline-none`).
- **Labels** — raw `<label>` with `text-[12px] font-medium text-ink-soft`.
  The app ships a `Label` component (`@ui`) rendering `font-ui text-[13px] text-ink`.
- **Success state paragraph** — `text-[14px]` instead of the dialog's `text-[13px]`.

---

## Target patterns

### 1. Buttons → `Button` component from `@ui`

- `variant="primary"` → `rounded-full bg-accent text-white hover:opacity-90`
- `variant="ghost"` → `rounded-full border border-line bg-paper text-ink-soft hover:bg-hover hover:text-ink`
- Works as a child of `<DialogClose asChild>` (it is a `forwardRef`).
- Accepts `type="submit"`, `disabled`, `className`, `onClick`.

### 2. Form inputs → app-wide input recipe

```
rounded-[9px] border border-line bg-code px-[11px] py-2 font-ui text-[13px] text-ink outline-none
focus-visible:ring-2 focus-visible:ring-accent placeholder:text-ink-soft disabled:opacity-50
```

`<textarea>` adds `resize-none`; height comes from `rows`. The `<select>` keeps
`h-9` for a one-line height.

### 3. Labels → `Label` from `@ui`

Renders `font-ui text-[13px] text-ink`. Use `<Label htmlFor="fb-...">` in place
of raw `<label>`.

---

## Hard constraint — keep native `<select>`

The Category control MUST remain a native `<select>`. The existing test does
`userEvent.selectOptions(getByLabelText(/Category/i), 'idea')`, which only works
on a native `<select>`, and the label association (`htmlFor`/`id`) keeps
accessibility intact. Only the styling is changed.

---

## Files changed

| File | Change |
|------|--------|
| `src/renderer/src/components/FeedbackDialog.tsx` | Replace three hand-built `<button>`s with `<Button>`, restyle `<select>`/`<textarea>`/`<input>` with the input recipe, replace raw `<label>`s with `<Label>`, tidy success-state paragraph size |
| `docs/plans/181-feedback-dialog-cohesion.md` | This plan doc |
| `docs/plans/README.md` | Status row for plan 181 |

No changes to `Button.tsx`, `Label.tsx`, the `@ui` index, `FeedbackDialog.test.tsx`,
the IPC layer, or any other file.

---

## Verification commands

```
pnpm typecheck
pnpm test -- src/renderer/src/components/FeedbackDialog.test.tsx
```

All existing tests must pass unchanged (no test modifications).

---

## Maintenance note

New dialogs in this codebase should follow the same pattern established here:

- Use `<Button variant="primary">` / `<Button variant="ghost">` for all actions
  inside dialogs — never hand-roll button chrome.
- Use the `rounded-[9px] border border-line bg-code ... focus-visible:ring-accent`
  recipe for all `<input>`, `<textarea>`, and `<select>` controls.
- Use `<Label htmlFor="...">` (from `@ui`) for form field labels.
- Avoid `dark:` variants — token layer handles theming.
