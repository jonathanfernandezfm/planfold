---
status: todo
version: 2
repo: acme/webapp
branch: refactor/api-client
---

# Refactor API client to use fetch + retry logic

The current axios-based client has global interceptors that cause test
isolation problems. Replace with a thin fetch wrapper with built-in retry.

:::fork{q="Retry strategy?"}
- option(id=exp, selected) Exponential back-off with jitter
- option(id=linear) Linear back-off
- option(id=none) No retry — let the caller decide
why: network blips are common; silent retry hides transient errors from users
:::

- [ ] Write new `apiClient.ts` with `fetch` + retry
- [ ] Remove axios dependency
- [ ] Update all call-sites
- [ ] Add integration tests with `msw`

:::risks
- risk(id=r1, severity=medium) Existing interceptors used by three teams — coordinate removal
- risk(id=r2, severity=low) Bundle size reduction may affect lazy-load chunking
:::
