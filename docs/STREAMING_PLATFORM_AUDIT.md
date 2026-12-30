# Streaming Platform — Audit Report

Generated: 2026-10-28. Branch: `feature/task-36-cancel-recording-fix`. Scope: whole repository (main app + admin-dashboard not audited).

## 1. Build / type-safety (critical)

- **TS config includes 833 MB of runtime data.** `tsconfig.json` `include: ["**/*.ts", ...]` matches `data/recordings/segments/*.ts`, causing `tsc --noEmit` to OOM. Type-checking is impossible today.
  - Fix: narrow include to `src/`, `prisma/`, `server.ts`, `next-env.d.ts`; or add `data`, `db`, `scripts` to `exclude`.
- **`next.config.ts` sets `typescript.ignoreBuildErrors: true`.** Combined with above, production builds never fail on type errors. Re-enable after fixing (1).
- **`reactStrictMode: false`** disables React's double-invoke safety checks, masking effect bugs.

## 2. Security

- **Open stream proxy** `/api/stream/[channelId]` (unauthenticated) fetches user-supplied `?url=`. `validateStreamUrl` only string-matches private-IP prefixes → DNS-rebinding / hostname-to-private-IP bypass. No rate limit. SSRF surface if deployed publicly.
- **Unauthenticated info leaks:** `/api/dvr/recording-status` exposes active schedule IDs, channel IDs, storage stats; `/api/system/worker-health` exposes DVR/EPG/storage metrics. Gate behind auth or a probe secret.
- **SSRF validator gaps:** IPv6 ULA, `0.0.0.0`, hostnames resolving to loopback not blocked. Add DNS resolution check.
- **Auth:** `NEXTAUTH_SECRET` is a dev default (`supersecret-dev-secret`); `NEXTAUTH_URL` points at localhost. Google OAuth empty → credentials provider auto-creates users ("sandbox mode") — must be disabled in prod. Rotate secret + URL before deploy.

## 3. Operational / reliability

- **833 MB `data/`** (recordings + segments) on disk; `data/` is untracked (not in .gitignore explicitly — just not tracked). Ensure persistent volume in prod (standalone output). `RECORDING_RETENTION_DAYS=14` cleanup may not cover `segments/`.
- **In-process worker split:** FFmpeg recorder + EPG sync run in `server.ts` parent; API routes run in spawned Next.js child. In-memory state does not cross processes (already handled via DB-as-truth in `recording-status`). Any new code assuming shared in-memory state will break — document this invariant.
- **In-memory rate limiter** won't coordinate across instances (fine for single instance).
- **PWA aggressive caching** (`aggressiveFrontEndNavCaching`, `cacheOnFrontEndNav`) can serve stale UI after deploys; `public/sw.js` modified — verify update flow.
- **Health probe** requires `HEALTH_PROBE_SECRET ≥32 chars`; if unset, `/api/internal/health-probe` returns 401 and monitoring silently fails.
- **External EPG feeds** (mitthu786.github.io, i.mjh.nz) are single points of failure; consider caching/fallback.
- **Channel reliability threshold (60)** may hide legitimately working channels on false-negative probes.

## 4. Code hygiene

- **Stray debug files in repo root:** `check-columns.js`, `check-db.ts`, `check-logs.js`, `check_user.sql`, `fix-users.js`, `probe-epg.js`, `probe-episodes.mjs`. Move to `scripts/` or delete.
- **`console.log` with user IDs** in `dvr/playback/[id]/route.ts` leaks identifiers to prod logs.
- **No CI config** visible; lint passes but type-check is broken, so nothing gates quality. Add workflow: tsc + lint + e2e.

## 5. Overlooked aspects

- `db/custom.db` is locally modified and historically tracked; `.gitignore` now ignores `db/`. Ensure prod uses a persistent volume, not ephemeral container FS (standalone output).
- `output: "standalone"` + `server.ts` (tsx) — verify production start path actually uses the standalone bundle.
- `next.config.ts` watchOptions ignores `*.db` — good, prevents HMR reload loops; ensure `data/` is also ignored to avoid watcher churn.
- EPG showId matching / series schedule filters were recently fixed (commit d38cf64) — regression-test these paths.

## Recommended first actions

1. Fix `tsconfig.json` excludes → run `tsc --noEmit` → fix real errors.
2. Set `typescript.ignoreBuildErrors: false`.
3. Rotate `NEXTAUTH_SECRET`, set proper `NEXTAUTH_URL`, disable sandbox auto-create in prod.
4. Gate `recording-status` and `worker-health` behind auth.
5. Clean up root debug files; add CI.
6. Add `data/` to webpack watchOptions ignored list.