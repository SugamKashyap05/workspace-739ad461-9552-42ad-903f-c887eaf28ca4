# Streaming Platform — Audit Report

Original audit: 2026-10-28 on `feature/task-36-cancel-recording-fix`.
Remediation update: 2026-12-30 on `remediation/baseline` (T1 baseline, T2 security, T3 deferred — admin dashboard explicitly out of scope, T4 storage cleanup, T5 quality gate).
Scope: main app only. `admin-dashboard/` was out of scope and was not modified.

## Current state

| Area | Status | Evidence |
|---|---|---|
| Build / lint / type-check | Pass | `npm run build`, `npm run lint`, `npx tsc --noEmit` exit 0 |
| E2E | Smoke 2/2 local; full suite not green (clip-creation/epg-grid navigation timeouts + retries) | `npm run test:e2e:smoke` (full suite needs the seeded local DB and is flaky in the sandbox) |
| `/api/stream/[channelId]` | Removed (T2) | Commit `1d55389`; route deleted, middleware branch removed, 404 + `nosniff` covered by `e2e/stream-route-404.spec.ts` |
| Orphan segments | Removed (T4) | Commit `52e32d5`; 3 files / 3491.5 MB; see `docs/orphan-report-2026-12-30.md` |
| CI | Added (T5) | `.github/workflows/ci.yml` — lint/tsc/build |
| `prisma/dev.db` | Untracked (T5) | Ignored by `*.db`; file remains locally, not in git |
| `data/`, `db/` | Ignored | Local-only; not tracked |

## 1. Build / type-safety

- **Resolved:** `tsconfig.json` excludes `data`, `db`, `scripts`, and `admin-dashboard`; `next.config.ts` sets `typescript.ignoreBuildErrors: false`. `tsc --noEmit`, `eslint`, and `next build` all pass (verified 2026-12-30). The October 28 claims about an 833 MB tsconfig include and broken type-checking are stale.
- **Remaining:** `reactStrictMode: false` still disables React double-invoke safety checks. The standalone output + `server.ts` production start path still needs a production smoke test. PWA caching can serve stale UI after deploys.

## 2. Security

- **Removed:** `/api/stream/[channelId]` (T2, commit `1d55389`). The unauthenticated `?url=` proxy and its middleware branch are gone; the route returns 404. The old string-prefix SSRF validator and its DNS-rebinding/IPv6 gaps no longer apply to a route that does not exist. `e2e/stream-route-404.spec.ts` asserts 404 and `nosniff`.
- **Auth-gated:** `/api/system/worker-health` and `/api/dvr/recording-status` require a session and return 401 unauthenticated (verified in code and by the T2 E2E). The October 28 "unauthenticated info leaks" findings are closed.
- **Remaining:** `NEXTAUTH_SECRET` is still the dev default and Google OAuth is empty (credentials provider auto-creates users in sandbox mode). Rotate the secret, set `NEXTAUTH_URL`, and disable sandbox auto-create or configure Google OAuth before any public deploy. Not changed in T5.
- The T2 E2E also asserts `/api/system/worker-health` returns 401 without a session; keep that regression.

## 3. Operational / reliability

- **Data:** after T4, `data/recordings` is 8 KB. The three orphan `.ts` segments (3491.5 MB) were deleted after an audit proved they belonged to `failed` schedules with `failed` media and no final MP4. `src/lib/recorder/orphan-sweep.ts` dry-runs by default, runs from `cleanupOldRecordings` hourly, and only touches failed/cancelled schedules with no final file (or no media); pending/active, in-progress, and completed finals are kept. `getTotalRecordingsSizeMB` now recurses into `segments/`, so the 50 GB cap sees real disk usage. See `docs/orphan-report-2026-12-30.md`.
- **Still true:** in-process worker split (FFmpeg/EPG in `server.ts`, API routes in a child process, DB-as-truth); in-memory rate limiter (single instance); aggressive PWA caching; health-probe secret requirement; external EPG feeds as single points of failure; `RELIABILITY_THRESHOLD = 60`.
- `db/custom.db` is local-only and gitignored; use a persistent volume in production. `prisma/dev.db` is ignored and untracked.

## 4. Code hygiene

- **Resolved:** the root debug files listed on 2026-10-28 (`check-columns.js`, `check-db.ts`, `check-logs.js`, `check_user.sql`, `fix-users.js`, `probe-epg.js`, `probe-episodes.mjs`) are gone. No `console.log` with user IDs was found in the playback/app paths checked.
- **Resolved:** CI now runs lint/tsc/build (`.github/workflows/ci.yml`). The full suite runs locally (`npm run test:e2e`) against the seeded `db/custom.db`; the two smoke specs are available via `npm run test:e2e:smoke`.
- ESLint has many rules disabled; `tsc --noEmit` is the primary type gate and passes.

## 5. Overlooked aspects

- `db/custom.db` is not tracked; `prisma/dev.db` is ignored/untracked (T5). Both are local/CI scratch artifacts, not deployment artifacts.
- `output: "standalone"` + `server.ts` still needs a production start-path check.
- `next.config.ts` watch options ignore `*.db` and `**/data/**`; good.
- EPG fixes from commit `d38cf64` remain; E2E covers the DVR/schedule and playback paths.

## Remaining production risks / recommended actions

1. Rotate `NEXTAUTH_SECRET`, set `NEXTAUTH_URL`, and disable sandbox auto-create or configure Google OAuth.
2. Verify the standalone production start (`npm start`) and a persistent volume for `db/custom.db` and `data/`.
3. Consider `reactStrictMode: true` in a separate change.
4. Add PWA cache invalidation/verification after deploys.
5. Add an EPG cache/fallback for the external feeds.
6. Run the full E2E suite in CI once a seeded database fixture is available; CI currently runs the verify gate (lint/tsc/build) only.

## Verification

- `npm run build` — exit 0
- `npm run lint` — exit 0
- `npx tsc --noEmit` — exit 0
- `npm run test:e2e:smoke` — 2/2 pass
- `npm run test:e2e` — attempted; not green in this sandbox (`clip-creation` `page.goto('/')` `ERR_ABORTED`/playback failures and retries). CI runs the verify gate only until a seeded E2E fixture exists.
- T4 orphan report: `docs/orphan-report-2026-12-30.md`
- T2 commit: `1d55389`; T4 commit: `52e32d5`; T5 commit: this commit.