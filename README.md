# VIMI WORKSPACE

**Tagline:** Plan. Manage. Deliver.  
Internal Monday.com-inspired work management platform built for **Vimi Magic**.

## Tech Stack

- **Framework:** Next.js (App Router), React, TypeScript
- **Styling:** Tailwind CSS, Lucide Icons, custom shadcn/ui primitives
- **Backend & Database:** Supabase (PostgreSQL, Auth, Realtime, Storage, Row Level Security)
- **Validation & Testing:** Zod, Vitest, React Testing Library
- **Deployment:** Vercel

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Add your Supabase project credentials (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).

> **Note:** When Supabase credentials are not yet configured locally, Vimi Workspace runs in **Local Workspace Persistence Mode** backed by `.vimi-data/workspace.json` via `/api/workspace-state` so all boards, groups, tasks, comments, team members, notifications, and dashboard calculations persist cleanly across refreshes. Once `.env.local` has Supabase credentials, the exact same services switch automatically to Supabase PostgreSQL, Auth, Realtime, and Storage.

### 3. Apply Supabase Schema & Seed

Run [`supabase/migrations/202612250001_initial_vimi_workspace.sql`](supabase/migrations/202612250001_initial_vimi_workspace.sql) and [`supabase/seed.sql`](supabase/seed.sql) against your Supabase database (via Supabase SQL Editor or `supabase db push`).

### 4. Optional AI Assistant Configuration

Add one provider API key in `.env.local`:
- `AI_PROVIDER=gemini` + `GEMINI_API_KEY=...`
- `AI_PROVIDER=openai` + `OPENAI_API_KEY=...`
- `AI_PROVIDER=anthropic` + `ANTHROPIC_API_KEY=...`

When unconfigured, the AI Assistant renders a clean setup state without fake responses.

### 5. Run Locally & Verify

```bash
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
```

## Shared Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Database Schema & RLS](docs/DATABASE_SCHEMA.md)
- [API & Component Contracts](docs/CONTRACTS.md)
- [Agent Coordination Rules](AGENTS.md)
