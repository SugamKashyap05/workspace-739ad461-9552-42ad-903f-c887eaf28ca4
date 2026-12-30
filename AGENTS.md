# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## Project Overview

This is an IPTV streaming platform built with Next.js 16 (App Router) and TypeScript. It aggregates live TV channels from multiple IPTV playlist sources, provides EPG (Electronic Program Guide) data, DVR recording schedules, a free content catalog (movies/anime/series), and a Formula 1 sources page. A separate admin-dashboard sub-project exists at `admin-dashboard/`.

## Key Commands

```bash
# Install dependencies
npm install

# Start development server (port 1919) — uses npx tsx to run server.ts
npm run dev

# Build for production
npm run build

# Start production server (port 1919) — uses npx tsx to run server.ts
npm start

# Lint
npm run lint

# Type-check (primary gate)
npx tsc --noEmit

# E2E smoke (starts/reuses the dev server on :1919)
npm run test:e2e:smoke

# Full E2E (uses the local db/custom.db)
npm run test:e2e

# Database: push schema changes
npm run db:push

# Database: generate Prisma client
npm run db:generate

# Database: run migrations
npm run db:migrate

# Health probe (requires HEALTH_PROBE_SECRET env var)
node scripts/health-probe.mjs
```

The dev/start scripts invoke `npx tsx server.ts` which starts the integrated in-process workers (FFmpeg recorder + EPG sync) and spawns Next.js as a child process. Bun is NOT required.

## Quality Gates

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test:e2e:smoke   # 2 smoke specs; starts/reuses the dev server on :1919
npm run test:e2e         # full suite; uses the local db/custom.db
```

Playwright starts the dev server and reuses one when already running (`playwright.config.ts` `webServer`). CI (`.github/workflows/ci.yml`) runs lint/tsc/build; E2E runs locally against the seeded `db/custom.db` (smoke or full).

## Architecture

### Monorepo Structure

The repo is a single Next.js application at the root, with a separate `admin-dashboard/` Next.js project (its own `package.json`, `prisma/`, `src/`). The main app is the primary project.

### Main App (`src/`)

```
src/
├── app/                    # Next.js App Router
│   ├── page.tsx            # IPTV Live TV player (homepage)
│   ├── layout.tsx          # Root layout with AuthProvider, ThemeProvider, Toaster
│   ├── discover/page.tsx   # Free content catalog (movies, anime, series)
│   ├── f1/page.tsx         # Formula 1 sources page
│   ├── dvr/page.tsx        # DVR recordings viewer
│   ├── login/page.tsx      # auth.signIn page
│   ├── api/                # API routes (see below)
│   ├── error.tsx           # Error boundary
│   └── not-found.tsx       # 404 page
├── components/
│   ├── ui/                 # shadcn/ui components (button, card, dialog, etc.)
│   ├── auth/               # LoginForm, UserMenu
│   ├── providers/          # AuthProvider
│   ├── theme-provider.tsx  # NextThemes wrapper
│   ├── theme-toggle.tsx    # Dark/light mode toggle
│   └── maintenance/        # MaintenanceScreen
├── hooks/
│   ├── use-hls-player.ts   # HLS.js player hook (m3u8 stream handling)
│   ├── use-mobile.ts       # Responsive breakpoint hook
│   └── use-toast.ts        # Sonner toast wrapper
├── lib/
│   ├── db.ts               # PrismaClient singleton (globalThis cache)
│   ├── auth.ts             # NextAuth config (Google + Credentials providers)
│   ├── config.ts           # SystemConfig loader (maintenance_mode, registration_enabled, etc.)
│   ├── epg/
│   │   ├── daemon.ts              # EPG sync worker (node-cron + on-demand)
│   │   └── channel-matching.ts    # EPG showId/series matching
│   ├── utils.ts            # cn() clsx+twMerge helper
│   ├── validations.ts      # Zod schemas for channels, favorites, history, feedback
│   ├── recorder/
│   │   ├── worker.ts         # FFmpeg recorder worker, retention, 50GB cap
│   │   └── orphan-sweep.ts   # Remove segments from failed/cancelled schedules
│   ├── reliability.ts      # Reliability score calculation + thresholds
│   ├── rate-limit.ts       # In-memory rate limiter for reliability reports
│   ├── logger.ts           # console interceptor that writes logs to DB (SystemLog)
│   ├── channel-health-service.ts   # Channel health probing
│   ├── channel-stats-service.ts    # View/favorite/broken report tracking + recompute
│   ├── iptv-sources/
│   │   ├── index.ts        # Fetch channels from all sources
│   │   ├── iptv-org.ts     # iptv-org playlist source
│   │   ├── free-tv.ts      # free-tv playlist source
│   │   ├── legal-plus.ts   # Legal Plus (premium FTA) source
│   │   ├── deduplicator.ts # Channel deduplication logic
│   │   ├── source-policy.ts # Active/selectable source enums and helpers
│   │   └── types.ts        # IPTVSource, ExtendedChannel types
│   ├── free-catalog/
│   │   ├── catalog.ts      # Free content items + filter options
│   │   └── types.ts        # ContentKind, PlaybackMode, RegionCode, FreeContentItem
│   └── f1-sources.ts       # F1 source data and types
├── types/
│   ├── iptv.ts             # EPGProgram type
│   └── next-auth.d.ts      # NextAuth type augmentation
└── (...other UI components)
```

### API Routes

All API routes live under `src/app/api/`:

| Route | Purpose |
|-------|---------|
| `api/iptv/channels` | Fetch channel list from IPTV sources with reliability/health stats |
| `api/iptv/epg` | Fetch EPG data by country code |
| `api/epg/[channelId]` | Get upcoming programs for a specific channel |
| `api/favorites` | CRUD for user favorites (auth required) |
| `api/history` | Watch history tracking |
| `api/reliability` | Report broken channels + get reliability scores |
| `api/feedback` | Channel issue feedback |
| `api/dvr/schedule` | Create recording schedules (auth required) |
| `api/dvr/schedules/[id]` | Cancel/delete a schedule (auth required) |
| `api/dvr/recording-status` | Active schedules + storage stats (auth required) |
| `api/system/worker-health` | Worker/DVR/EPG/storage metrics (auth required) |
| `api/dvr/playback/[id]` | Stream recorded media |
| `api/trending` | Trending channels data |
| `api/catalog/items` | Free content catalog items with filters |
| `api/catalog/sources` | Available free content providers |
| `api/system/public-config` | Public system config (quality, etc.) |
| `api/internal/health-probe` | Authorized health check endpoint |
| `api/auth/[...nextauth]` | NextAuth handler |

> `api/stream/[channelId]` was removed in remediation T2 (2026-12-30); it returns 404. Playback uses the existing source streams.

### Database (SQLite via Prisma)

Schema is at `prisma/schema.prisma`. Key models: `User`, `Account`, `Session`, `Favorite`, `WatchHistory`, `ChannelFeedback`, `ChannelStats`, `ChannelHealth`, `EpgProgram`, `RecordingSchedule`, `RecordedMedia`, `SystemConfig`, `SystemLog`, `ChannelAlternative`, `Post`.

### Admin Dashboard (`admin-dashboard/`)

A separate Next.js project with its own `package.json`, Prisma schema, and auth setup. Used for management/administration of the main app.

## Key Patterns & Conventions

- **Package manager**: bun (lockfile: `bun.lock`)
- **Dev server port**: 1919 (defined in `package.json` scripts and `Caddyfile`)
- **Auth**: NextAuth.js with JWT session strategy; Google OAuth + credentials provider (auto-creates users in sandbox mode)
- **TypeScript path alias**: `@/*` maps to `./src/*`
- **Styling**: Tailwind CSS v4 with shadcn/ui components, `cn()` helper for class merging
- **State management**: Zustand for client state, TanStack Query for data fetching
- **Validation**: Zod schemas in `src/lib/validations.ts` shared across API routes
- **Rate limiting**: In-memory per-IP rate limiting for reliability reports (5 per channel per 5 min, 10 distinct channels per hour)
- **Health monitoring**: `ChannelHealth` and `ChannelStats` tables track probe results and reliability scores; `RELIABILITY_THRESHOLD = 60` is the cutoff for showing/hiding channels

## Environment Variables (`.env`)

```
DATABASE_URL="file:../db/custom.db"
NEXTAUTH_SECRET="supersecret-dev-secret"
NEXTAUTH_URL="http://localhost:1919"
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
EPG_XMLTV_URL="https://i.mjh.nz/PlutoTV/us.xml.gz"
RECORDING_RETENTION_DAYS="14"
```

## Important Notes

- The `db/custom.db` SQLite file is local-only and gitignored (`db/`); it is not tracked. `prisma/dev.db` is ignored by `*.db` and is not tracked. Keep `data/` on persistent storage.
- The `HEALTH_PROBE_SECRET` env var must be set (≥32 chars) for the health probe endpoint to work.
- The `scripts/health-probe.mjs` script requires `HEALTH_PROBE_SECRET` to be set.
- `scripts/orphan-sweep.ts` dry-runs by default; `--apply` deletes segment files from failed/cancelled schedules with no final media. The recorder worker runs it in `cleanupOldRecordings` every hour.
- `next.config.ts` uses `@ducanh2912/next-pwa` for PWA support (disabled in dev).
- ESLint has many rules disabled to reduce noise; the project relies on TypeScript's type checking as the primary quality gate.