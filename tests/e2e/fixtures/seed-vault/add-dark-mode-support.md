---
status: done
version: 3
repo: acme/webapp
branch: feat/dark-mode
---

# Add dark mode support

Ship a system-preference-aware dark theme using CSS custom properties so all
surfaces flip without per-component `dark:` variants.

:::callout{kind=tip}
Use `prefers-color-scheme` media query in the token layer only. Components
must not query the media feature directly.
:::

:::diagram{kind=flow}
tailwind.css tokens -> CSS variables -> Tailwind utilities -> Components
:::

- [x] Define `--color-*` tokens for light and dark
- [x] Wire `prefers-color-scheme` listener in `useTheme`
- [x] Add theme toggle button to the rail header
- [x] Verify contrast ratios meet WCAG AA

:::criteria
- [ ] All text/background pairs ≥ 4.5 : 1 contrast ratio
- [ ] Theme toggle persists across reloads via localStorage
- [ ] No flash of wrong theme on initial paint
:::
