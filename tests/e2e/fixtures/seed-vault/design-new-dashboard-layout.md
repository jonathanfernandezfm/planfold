---
status: todo
version: 1
repo: acme/webapp
branch: feat/dashboard-v2
---

# Design new dashboard layout

The current dashboard crams too many widgets into one view. A two-column
layout with collapsible sections will improve scannability.

:::fork{q="Which layout approach?"}
- option(id=grid, selected) CSS Grid with named areas
- option(id=flex) Flexbox columns
- option(id=library) Layout library (react-grid-layout)
why: grid areas are self-documenting and easy to rearrange
:::

- [ ] Wireframe in Figma
- [ ] Agree column widths with design team
- [ ] Implement responsive breakpoints
- [ ] Write Storybook stories for each widget slot
