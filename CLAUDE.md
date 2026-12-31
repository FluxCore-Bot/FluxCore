# FluxCore — Claude Code Context

## Project Identity

FluxCore is a modular Discord bot framework with an integrated admin dashboard. It's a pnpm monorepo using TypeScript, Docker-first development, and PostgreSQL.

**Design System:** "The Obsidian Engine" — dark, technical, premium. See `/design.md` for full tokens.

## Architecture

```
apps/bot/          → Discord bot (discord.js v14)
apps/dashboard/    → Admin UI (Fastify 5 API + React 19 SPA, Vite 6, TanStack Router)
packages/config/   → Environment & configuration
packages/types/    → Shared TypeScript interfaces
packages/utils/    → Logger, embeds, permissions, time helpers
packages/database/ → Prisma 7 ORM + PostgreSQL 18
packages/systems/  → Systems shared by bot and dashboard, one folder per module
```

**Orchestration:** Turborepo 2.5 for task running and caching.

## Hard Constraints

- **All `pnpm add/install` commands MUST run inside Docker** — host node_modules are owned by root
- **Docker-first:** Use `pnpm dev`, `pnpm test`, etc. (these run via docker-compose)
- **Strict TypeScript** — no `any` unless absolutely unavoidable
- **Feature toggles** — all features are per-guild configurable via database
- **Single source of truth** — PostgreSQL is canonical; in-memory caches sync back
- **No .env access** — never read/write `.env` files; use `.env.example` for reference

## Development Commands

```bash
pnpm dev              # Full stack (bot + dashboard + postgres)
pnpm dev:bot          # Bot + postgres
pnpm dev:dashboard    # Dashboard + postgres
pnpm test             # Run tests (Vitest)
pnpm typecheck        # TypeScript checks
pnpm db:migrate       # Create/apply Prisma migrations
pnpm db:generate      # Regenerate Prisma client
pnpm deploy:commands  # Register Discord slash commands
```

## Key Patterns

- **Commands** live in `apps/bot/src/features/<module>/commands/` — one file per command
- **Events** live in `apps/bot/src/events/` — one file per gateway event
- **Dashboard routes** live in `apps/dashboard/src/server/features/<module>/routes.ts`
- **Dashboard pages** live in `apps/dashboard/src/client/routes/guild/$guildId/<module>.tsx`; their components and hooks in `apps/dashboard/src/client/features/<module>/`
- **Systems** (shared by bot and dashboard) live in `packages/systems/src/`
- **Database schema** is at `packages/database/prisma/schema.prisma`

## Styling (Dashboard)

- Tailwind CSS 4 with custom tokens from the Obsidian Engine design system
- Radix UI for accessible primitives
- Lucide icons at 1.5px stroke
- Colors: background `#0e0e10`, primary `#a3a6ff`, surfaces are tonal shifts
- Typography: Inter (body), Space Grotesk (labels), JetBrains Mono (code)
- **ALWAYS use shadcn/ui components** from `apps/dashboard/src/client/shared/ui/` when a matching component exists (button, input, select, dialog, card, table, tabs, badge, checkbox, label, textarea, switch, slider, popover, dropdown-menu, tooltip, alert, separator, skeleton, scroll-area, progress, collapsible, sonner). Never reimplement or use raw HTML/Radix directly when a shadcn wrapper is available.

## Active Modules

Every module in the tables below is built, plus Utility, TempVoice and Actions/Automation. Only the Economy System is still planned.

## Implementation Plan

**Full plan:** `docs/implementation-plan.md` — master roadmap with phase ordering and dependencies.
**Feature specs:** `docs/features/*.md` — detailed specs per feature (DB schema, API, commands, dashboard).

**IMPORTANT: Always read the relevant feature spec before implementing a module.**

### Phase 1 — Moderation Foundation

| Module | Spec | Status |
|--------|------|--------|
| Warn System + Escalation | `docs/features/warn-system.md` | ✅ Done |
| Enhanced Moderation | `docs/features/moderation.md` | ✅ Done |
| Logging System | `docs/features/logging.md` | ✅ Done |

### Phase 2 — Community Engagement

| Module | Spec | Status |
|--------|------|--------|
| Welcome & Farewell | `docs/features/welcome-farewell.md` | ✅ Done |
| Reaction/Button/Dropdown Roles | `docs/features/reaction-roles.md` | ✅ Done |
| Leveling / XP System | `docs/features/leveling.md` | ✅ Done |

### Phase 3 — Community Tools

| Module | Spec | Status |
|--------|------|--------|
| Ticket System | `docs/features/tickets.md` | ✅ Done |
| Suggestions | `docs/features/suggestions.md` | ✅ Done |
| Starboard | `docs/features/starboard.md` | ✅ Done |
| Giveaways | `docs/features/giveaways.md` | ✅ Done |

### Phase 4 — Automation & Protection

| Module | Spec | Status |
|--------|------|--------|
| Anti-Raid | `docs/features/anti-raid.md` | ✅ Done |
| Custom Commands | `docs/features/custom-commands.md` | ✅ Done |
| Scheduled Messages | `docs/features/scheduled-messages.md` | ✅ Done |

### Cross-Cutting

| Module                | Spec                                     | Status      |
|-----------------------|------------------------------------------|-------------|
| Dashboard Permissions | `docs/features/dashboard-permissions.md` | ✅ Done |

### Scheduled (Later)

- Economy System — high complexity, build after core features stabilize

### Skipped (Discord Native Handles These)

Polls, AutoMod keyword/spam, Timeout, Onboarding, Server Guide, Welcome Screen, Verification Levels, Forum Channels, Threads, Slowmode, Server Insights, Permissions, Pause Invites, Invite Tracking

## Testing

### MANDATORY: Every Feature Must Include Tests

**This is non-negotiable.** When implementing any feature, you MUST write tests that cover it. No PR or feature is complete without corresponding test files. Do not skip tests under any circumstance.

### Test Infrastructure

```bash
pnpm test                # Unit tests (mocked DB, fast)
pnpm test:integration    # Integration tests (real test DB via Docker)
pnpm test:all            # Both unit + integration
```

### Test Categories

| Category | Location | DB | When to use |
|----------|----------|-----|-------------|
| **Unit** | `apps/bot/tests/`, `apps/dashboard/tests/` | Mocked | Logic in isolation — commands, routes, utils |
| **Integration** | `packages/systems/tests/integration/` | Real PostgreSQL | Cross-boundary: dashboard writes → bot reads |
| **Sync** | `packages/systems/tests/integration/cache-sync.test.ts` | Real PostgreSQL | Cache invalidation pipeline |

### File Naming Convention

Test files mirror the source structure:

```
src/features/moderation/commands/warn.ts → tests/features/moderation/commands/warn.test.ts
src/server/features/logging/routes.ts    → tests/server/features/logging/logging.test.ts
packages/systems/src/actions/config.ts → packages/systems/tests/integration/actions-sync.test.ts
```

### What to Test Per Feature Type

**Bot command** — test for each command:
- Permission checks (user lacks permission → error reply)
- Happy path (valid args → correct action + reply)
- Edge cases (missing member, invalid args, bot can't act on target)
- Use `createMockInteraction()` and `createMockMember()` from factories

**Dashboard API route** — test for each route:
- Auth: unauthenticated request → 401
- Auth: user without guild permission → 403
- Happy path: valid request → correct DB write + response
- Validation: bad input → 400
- Use `buildApp()` pattern with real Fastify + mocked session/DB

**System with cache sync** (actions, tempVoice) — integration tests:
- Dashboard writes to DB → bot cache reload → cache has correct data
- Updates propagate correctly
- Deletes remove from cache
- Cache invalidation records are created
- Use real test DB, `createActionRule()` / `createStarboardSettings()` factories

**Shared package functions** (utils, types) — unit tests:
- Pure function: input → expected output
- Error cases: bad input → correct error

### Mocking Rules

1. **NEVER mock the database in integration tests** — use the real test PostgreSQL
2. **ALWAYS mock Discord.js objects** — use `createMockInteraction()`, `createMockMember()`
3. **ALWAYS mock external HTTP** — Discord API calls, webhook sends
4. **Use `vi.mock()` at the top** of test files, before any imports
5. **Use factories** from `packages/systems/tests/helpers/factories.ts` — do NOT create ad-hoc mocks
6. **Mock the logger** in all tests: `vi.mock("@fluxcore/utils", ...)` with silent stubs

### Test Factories (shared helpers)

Located at `packages/systems/tests/helpers/`:

```typescript
// DB factories (for integration tests — write to real DB)
createActionRule({ guildId, eventType, actions, ... })
createActionGuildSettings({ guildId, maxRules, ... })
createStarboardSettings({ guildId, channelId, threshold, ... })
createCacheInvalidation(guildId, action)

// Mock factories (for unit tests — no DB)
createMockInteraction({ ... })
createMockMember({ id, bannable, displayName, ... })
createMockSession({ userId, guilds, ... })
```

### Coverage Requirements

Every public function must have at minimum:
- **Happy path test** — normal usage works correctly
- **Error/edge case test** — bad input, missing data, permission denied
- **For sync flows:** test that cache reflects DB changes after reload

### Integration Test Setup

Integration tests use a dedicated Docker PostgreSQL (`docker-compose.test.yml`).
The test database uses `tmpfs` for speed and is destroyed after each run.

```typescript
// Standard integration test structure
beforeAll(() => setupTestDatabase())
beforeEach(() => cleanTestData())
afterAll(() => teardownTestDatabase())
```

---

## Agent Workflow

### Memory System

Persistent memory lives at: `~/.claude/projects/-home-abdulkhalek-Projects-FluxCore/memory/`

**ALWAYS save to memory when:**
- An architectural decision is made (e.g. "chose Zustand over Redux because...")
- A new constraint is discovered (e.g. "Postgres 18 needs a specific volume mount path")
- User corrects your approach or confirms a non-obvious choice
- Project phase or priorities change
- You learn about external references (Linear boards, Figma links, etc.)

**Memory types:** `user`, `feedback`, `project`, `reference` — use the right type.

### Before Starting Work

1. The `SessionStart` hook auto-loads: branch, uncommitted files, recent commits, project phase, open TODOs
2. Read relevant memories if the task touches areas with known constraints
3. For large changes, propose a plan before coding

### While Working

- The `UserPromptSubmit` hook adds current branch + dirty file count to every prompt
- The `PreToolUse` hooks will auto-block unsafe operations (pnpm outside docker, .env access)
- The `PostToolUse` hook will remind you about migrations if you touch schema.prisma
- When editing dashboard UI, the style guard reminds you of design system tokens

### After Completing Work

- The `Stop` hook checks if your conversation involved significant decisions — if so, it reminds you to save to memory
- Always verify your changes: `pnpm typecheck` for type safety, `pnpm test` if tests exist for changed code
- If you modified the database schema: `pnpm db:generate` then `pnpm db:migrate`

### Adding New Modules

When implementing a new module from the planned list:

1. **Bot command:** Create `apps/bot/src/features/<module>/commands/` directory
2. **Database:** Add models to `packages/database/prisma/schema.prisma`
3. **System logic:** Add to `packages/systems/src/<module>/` if shared between bot and dashboard
4. **Dashboard API:** Add routes in `apps/dashboard/src/server/features/<module>/routes.ts` and register them in `apps/dashboard/src/server/index.ts`
5. **Dashboard UI:** Add page `apps/dashboard/src/client/routes/guild/$guildId/<module>.tsx`, its route in `apps/dashboard/src/client/main.tsx` and its menu entry in `apps/dashboard/src/client/shared/lib/navigation.ts`
6. **Guild config:** Add feature toggle to guild settings schema
7. **Types:** Export shared interfaces from `packages/types/`
8. **Tests (MANDATORY):**
   - Unit tests for bot commands in `apps/bot/tests/features/<module>/commands/`
   - Unit tests for dashboard routes in `apps/dashboard/tests/server/features/<module>/`
   - Integration tests for sync flows in `packages/systems/tests/integration/`

### Git Workflow

- Work on feature branches: `feat/<module>-<feature>`, `fix/<description>`
- Commit messages: `feat(module): description` or `fix(module): description`
- One logical change per commit

## Hooks Reference

Active hooks (configured in `.claude/settings.json`):

| Hook | Event | What it does |
|------|-------|-------------|
| `session-context.sh` | SessionStart | Loads git state, TODOs, project phase into context |
| `prompt-context.sh` | UserPromptSubmit | Injects branch + dirty file count per prompt |
| `guard-pnpm.sh` | PreToolUse (Bash) | Blocks pnpm add/install outside Docker |
| `dashboard-style-guard.sh` | PreToolUse (Edit/Write) | Reminds about design tokens for dashboard files |
| `env-guard.sh` | PreToolUse (Read/Edit/Write) | Blocks access to .env files |
| `schema-change-detector.sh` | PostToolUse (Edit/Write) | Reminds about migrations after schema changes |
| `memory-reminder.sh` | Stop | Prompts to save significant learnings to memory |
| `test-reminder.sh` | Stop | Warns if new source files lack corresponding test files |

## Documentation

- `/design.md` — Full design system specification
- `/docs/ui-ux-agent-prompt.md` — UI/UX design brief
- `/docs/automation-improvement-workflow.md` — Automation workflow docs
