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

:::questions
- question(id=q1) Do we need server-side hydration of the token?
- question(id=q2, resolved) Should the context live at router root or app shell?
:::

:::matrix{q="Auth state location?"}
criteria: simplicity, SSR-fit, refactor-cost
- option(id=store) Store + selector | high | low | med
- option(id=context) Context + hook | high | high | low
- option(id=url) URL + loader | low | high | high
winner: context
:::

:::diagram{kind=sequence}
Client -> API: GET /session
API -> DB: loadUser
DB --> API: user
API --> Client: 200 {user}
:::

Wrap-up prose after the callout.
