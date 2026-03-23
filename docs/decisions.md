# Architecture Decision Records — SlowBooks

## ADR-001: pnpm workspaces monorepo

**Date:** 2026-03-22
**Status:** Accepted

### Context
Need a single repo for desktop (Electron) + web (React/Vite) + API (Fastify) with shared types and schemas.

### Decision
pnpm workspaces with three packages (`db`, `api`, `shared`) and two apps (`desktop`, `web`).

### Consequences
- Single `pnpm install` at root installs all deps.
- `workspace:*` protocol for internal deps — always uses local version.
- TypeScript project references for incremental build.

---

## ADR-002: SQLite REAL for money

**Date:** 2026-03-22
**Status:** Accepted

### Context
Need to store USD monetary amounts. Common approaches: integer cents, REAL dollars.

### Decision
Store as REAL (USD dollars, 2 decimal places). Round to 2dp at service layer before every write.

### Consequences
- No integer-to-display conversion needed in UI.
- Service layer is responsible for `Math.round(x * 100) / 100` before writes.
- Never round in routes or React components.

---

## ADR-003: DB adapter via single env var

**Date:** 2026-03-22
**Status:** Accepted

### Context
Phase 1 = SQLite desktop, Phase 3 = PostgreSQL SaaS. Need zero business-logic changes to switch.

### Decision
`createDB()` in `packages/db/src/index.ts` reads `DB_DRIVER`. `sqlite` → `SqliteDialect`, `postgres` → `PostgresDialect`. All services receive the `Kysely<DB>` instance — they never import a dialect.

### Consequences
- One env var change deploys to PostgreSQL.
- All 73 table interfaces in `types.ts` must stay compatible with both dialects.

---

## ADR-004: No Opening Balance Equity account

**Date:** 2026-03-22
**Status:** Accepted

### Context
QuickBooks forces OBE for initial setup, which confuses non-accountants.

### Decision
`opening_balance_entries` wizard collects account + balance + date. On wizard completion, auto-converts to `journal_entries`. Status goes `pending` → `converted` (locked, read-only).

### Consequences
- No OBE account in Chart of Accounts.
- Setup wizard is a required 5-step flow before first use.

---

## ADR-005: Recharts version-pinned

**Date:** 2026-03-22
**Status:** Accepted

### Context
Dashboard layout must be stable across updates. Recharts has had breaking API changes between minor versions.

### Decision
Pin Recharts to `2.12.7` in `apps/web/package.json`. Never use `^` or `~` range. Manual upgrade only with full regression test.

### Consequences
- `pnpm update recharts` will not upgrade it.
- Must manually test all 8 dashboard widgets after any Recharts version change.
