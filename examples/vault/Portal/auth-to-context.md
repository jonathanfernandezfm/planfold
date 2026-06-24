---
status: doing
version: 1
repo: valannia/portal
branch: feat/auth-context
---

# Migrate auth state to React Context

Auth state is threaded through props and a singleton today, which makes
session-dependent components hard to test.

:::fork{q="Where should auth state live?"}
- option(id=store) Store + selector
- option(id=context, selected) Context + hook
- option(id=url) URL + loader
why: shallow tree, SSR next
:::

:::diagram{kind=flow}
Router root -> AuthProvider* -> useAuth() -> Components
:::

- [x] Add AuthProvider + typed context
- [/] Write useAuth() + shim
- [ ] Migrate call-sites, delete singleton
