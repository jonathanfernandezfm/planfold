---
status: doing
version: 1
repo: demo/app
---

# Extended blocks showcase

Intro prose for the extended-blocks fixture.

:::callout{kind=warning}
**Heads up:** clear the singleton cache before deploy, or stale tokens persist.
:::

:::ref
- file(src/auth/session.ts) Session singleton + token state
- file(src/auth/useAuth.ts) Hook consumers
:::

:::code{lang=ts,title="useAuth signature"}
-export function useAuth(): Token { return singleton }
+export function useAuth(): AuthState {
+  return useContext(AuthContext)
+}
:::

:::criteria
- [x] Session expires after 15 min idle
- [ ] useAuth returns null until hydrated
- [ ] No singleton import remains
:::

Wrap-up prose after the callout.
