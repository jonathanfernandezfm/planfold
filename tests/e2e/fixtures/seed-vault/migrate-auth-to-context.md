---
status: doing
version: 4
repo: acme/webapp
branch: feat/auth-context
---

# Migrate auth state to React Context

Auth state is currently threaded through props and a singleton. Centralising
it removes the singleton and makes the auth contract explicit.

:::fork{q="Where should auth state live?"}
- option(id=store) Store + selector
- option(id=context, selected) Context + hook
- option(id=url) URL + loader
why: shallow tree, no SSR planned
:::

:::diagram{kind=flow}
Router root -> AuthProvider* -> useAuth() -> Components
:::

:::callout{kind=info}
The singleton lives in `src/auth/singleton.ts`. Delete it once all call-sites
are migrated; CI will catch any stragglers.
:::

- [x] Add AuthProvider + typed context
- [/] Write useAuth() + shim
- [ ] Migrate call-sites, delete singleton
- [ ] Add unit tests for useAuth hook

:::code{lang=typescript title="AuthProvider skeleton"}
export const AuthContext = React.createContext<AuthState | null>(null)
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<AuthState>(initialState)
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}
export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
:::
