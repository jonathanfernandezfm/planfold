---
status: doing
version: 2
repo: acme/api
branch: feat/pg-pool
---

# Add Postgres connection pool

Single-connection setup can't handle concurrent requests under load. Switch to
`pg` Pool with sensible defaults, wired through the DI container.

:::fork{q="Pool library?"}
- option(id=pg, selected) node-postgres pg.Pool
- option(id=pgbouncer) PgBouncer sidecar
- option(id=prisma) Prisma connection pool
why: pg.Pool is already in the dependency tree; no extra infrastructure
:::

:::diagram{kind=flow}
Request -> Service -> Repository -> pg.Pool -> Postgres
:::

- [x] Install / configure pg.Pool in DI container
- [/] Update all repository classes to use pool
- [ ] Add health-check endpoint that tests the pool
- [ ] Load test at 100 rps to confirm connection saturation is resolved

:::callout{kind=warning}
Pool max defaults to 10 connections. Coordinate with the DBA before increasing
beyond 25 on the shared dev cluster.
:::

:::questions
- q(id=q1) What is the right `idleTimeoutMillis` for production?
- q(id=q2) Should we use a read-replica pool for SELECT-heavy endpoints?
:::
