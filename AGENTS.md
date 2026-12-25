# AGENTS.md — Vimi Workspace Engineering Coordination

**Product:** VIMI WORKSPACE (`Plan. Manage. Deliver.`)  
**Organization:** Vimi Magic (internal operations workspace only)  
**Repository:** `vimi-workspace`

## Agent Division of Ownership

To avoid conflicting implementations in the same repository:

1. **Antigravity (UI/UX, Frontend & Client Architecture)**
   - Owns `app/(app)/**`, `app/login/**`, `components/**`, `hooks/**`, and visual fidelity against the Monday.com reference layout.
   - Connects every UI action through the typed service interfaces in `lib/services/*` and shared domain types in `types/domain.ts`.
   - Must never access Supabase service-role secrets or AI provider keys in client code.

2. **Codex (Architecture Review, Database, Security & Testing)**
   - Reviews `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, and `docs/CONTRACTS.md`.
   - Maintains `supabase/migrations/**`, `supabase/seed.sql`, RLS policies, auth middleware, server-side API route validation (`lib/validations/schemas.ts`), and automated Vitest/integration test suites (`tests/**`).
   - Can inspect browser bundles or endpoints with REA (`rea-agents`) when auditing client exposure (`rea audit-release-exposure`).

## Non-Negotiable Rules

- **Single source of truth:** All data models live in `types/domain.ts` and must stay aligned with `supabase/migrations/*.sql`.
- **No fake backend statistics:** Dashboard KPIs and charts (`lib/services/dashboard-service.ts`) must always compute dynamically from live board and task records.
- **No fake AI output:** `/api/ai` (`lib/services/ai-service.ts`) must return an explicit `configured: false` setup state when `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` are absent. Never return mock AI prose or embed API keys in `NEXT_PUBLIC_*` variables.
- **No dead UI controls:** Every visible button, tab, toolbar option, filter, sort, and drawer control must perform its action or open a clearly labeled coming-soon/setup state where deferred.
- **Keep docs & contracts synced:** Any change to tables, columns, or API routes requires updating `docs/DATABASE_SCHEMA.md` and `docs/CONTRACTS.md` in the same commit.
