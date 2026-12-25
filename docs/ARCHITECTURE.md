# VIMI WORKSPACE — System Architecture

> **Tagline:** Plan. Manage. Deliver.  
> **Scope:** Single-organization internal work management platform for **Vimi Magic**.

## 1. Visual & Layout Architecture

The application strictly follows a 3-region productivity layout matching the reference workspace structure:

1. **Global Top Bar (`48px` height, `#f6f7fb` surface, `1px` bottom border `#d0d4e4`)**
   - Left: Vimi Magic brand mark + `Vimi Magic · Internal Workspace` pill
   - Center: Global search trigger pill (`Search for anything...` + `Ctrl K`) searching Tasks, Boards, and Team Members
   - Right: Notifications bell (with unread badge), Inbox button (unread count), Invite team member button, Apps/Integrations quick menu, Help modal, App Switcher grid, and User Profile menu
2. **Left Global Navigation Rail (`64px` fixed width on desktop, collapsible on mobile)**
   - `Workspace` (`/workspace` or active board)
   - `Sidekick` (opens practical AI Assistant panel)
   - `Agents` (shows AI/Workspace Agents status & board agents)
   - `Vibe` (clean coming-soon productivity canvas state)
   - `Workflows` (board automations summary & rule manager)
   - `Notetaker` (`/meetings` — Meeting Recordings & Notes)
   - `More` (floating popover matching reference screenshot: Favorites, My work, Template center, Docs hub, Autopilot hub, Customize menu)
3. **Workspace Sidebar (`248px` width, white `#ffffff` panel, collapsible via `«`)**
   - Header: `Workspace` label, `...` menu, inline filter search icon, collapse toggle (`«`)
   - Workspace switcher pill (`V` Vimi Magic · `Main workspace`) + `+` quick create button
   - Core links: `Workspace Home` (`/workspace`), `My Work` (`/my-work`), `Meeting Recordings` (`/meetings`), `Team Members` (`/team`)
   - `Content` section with `+` create board/dashboard button:
     - Interactive Board items (selected board highlighted in `#cce5ff` soft blue)
     - `Dashboard and reporting` (`/dashboard`)
   - Pinned footer: `Knowledge files` (`/knowledge`) & `Workspace Settings` (`/settings`)

## 2. Design Tokens & Color System

- **Canvas / Rail Surface:** `#f6f7fb` / `#eceff8`
- **Primary Surface:** `#ffffff`
- **Border / Hairline:** `#d0d4e4` (cards & containers), `#e6e9ef` (table cell dividers)
- **Primary Brand Blue:** `#0073ea` (hover `#0060b9`, subtle active fill `#cce5ff` / `#dceeff`)
- **Text:** Primary `#323338`, Secondary `#676879`, Muted `#9699a6`
- **Status Colors (Full-bleed table cells + chart series):**
  - `Done`: `#00c875`
  - `Working on it`: `#fdab3d`
  - `Stuck`: `#df2f4a`
  - `Not Started`: `#c4c4c4`
  - `On Hold`: `#9d50dd`
- **Priority Colors:**
  - `Critical`: `#333333`, `High`: `#401694`, `Medium`: `#5559df`, `Low`: `#579bfc`

## 3. Data & Persistence Architecture

```text
UI Components (React Client / Server Components)
       │
       ▼
Workspace Store & Hooks (hooks/useWorkspaceStore.tsx)
       │  ├── Subscribes to Supabase Realtime (postgres_changes)
       │  └── Calls typed services (lib/services/*)
       ▼
Service Layer (lib/services/)
  ├── When NEXT_PUBLIC_SUPABASE_URL + ANON_KEY are set:
  │     └── @supabase/ssr + PostgreSQL + RLS + Storage + Auth
  └── When Supabase env vars are unconfigured (local preview/bootstrap):
        └── Server-backed JSON persistence API (/api/workspace-state)
            stored in .vimi-data/workspace.json (with full CRUD persistence across refreshes)
```

All calculations (KPI cards, status pie proportions, owner bar counts, overdue detection, workload totals, group summary bars) run through pure functions in `lib/services/dashboard-service.ts` against actual board/task records.

## 4. Security & AI Boundaries

- **Row Level Security (RLS):** Every table in `supabase/migrations/202612250001_initial_vimi_workspace.sql` enables RLS with role checks (`admin`, `manager`, `member`).
- **Server-only secrets:** `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, and `ANTHROPIC_API_KEY` are read exclusively in server code (`app/api/**`, `lib/supabase/admin.ts`, `lib/services/ai-service.ts`).
- **AI Provider Abstraction:** `lib/services/ai-service.ts` detects configured keys dynamically (`AI_PROVIDER=gemini|openai|anthropic`). When unconfigured, `/api/ai` returns HTTP `200` with `{ configured: false }` and the UI renders an explicit setup card without fabricating AI responses.
