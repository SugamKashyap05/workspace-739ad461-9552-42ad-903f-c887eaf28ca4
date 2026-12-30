# Design: In-Process Integration for IPTV Streaming System

> **Status note (2026-12-30):** This design proposed a `/api/stream/[channelId]` proxy route. That route was removed in remediation T2 (commit `1d55389`); playback uses the existing source streams. The recorder/EPG in-process architecture remains implemented. Treat the proxy sections as historical.

## Context

The IPTV streaming platform previously had three standalone background processes running outside the Next.js server — a FFmpeg recorder daemon (`mini-services/recorder-daemon.ts`), an EPG sync cron (`mini-services/epg-sync.ts`), and the Next.js web server. These have been migrated into in-process workers: recorder worker at `src/lib/recorder/worker.ts` and EPG sync worker at `src/lib/epg/daemon.ts`, both started via side effects in `server.ts`. The Next.js dev server (and production server via `server.ts`) manages both HTTP requests and background workers in a single process.

Additionally, the analysis identified critical bugs (random channel IDs breaking dedup/favorites/history, DB column name mismatches preventing health status display), security gaps (unauthenticated reliability flooding, hardcoded secrets, world-accessible recordings), and code quality issues (1784-line page, duplicated M3U parsing, three copies of `getSourceName`).

**Goal:** All runtime workers start/stop with `bun run dev` (single process). All bugs fixed. Security hardened. Codebase cleaned up.

## Architecture

### Process Model (After)

```
bun run dev
  └── Next.js server process
        ├── HTTP server (API routes + pages)
        ├── Recorder Worker (in-process, polls RecordingSchedule)
        ├── EPG Sync Worker (in-process, node-cron + on-demand)
        └── (Stream Proxy removed in T2; playback uses source streams)
```

All workers share one PrismaClient instance (the existing globalThis singleton in `src/lib/db.ts`) and the same Node.js event loop. The Next.js server lifecycle manages startup and shutdown.

### Key Components

| Component | File | Changes |
|-----------|------|---------|
| Recorder Worker | `src/lib/recorder/worker.ts` (new path) | Moved from `mini-services/recorder-daemon.ts`. Exports `startRecorderWorker()` and `stopRecorderWorker()`. Adds concurrency limit (max 3 FFmpeg processes). Uses DB status directly instead of in-memory map. |
| EPG Sync Worker | `src/lib/epg/daemon.ts` (new path) | Moved from `mini-services/epg-sync.ts`. Exports `startEpgSync()` and `stopEpgSync()`. Wraps existing node-cron + on-demand capability. |
| Stream Proxy | Removed in T2 (2026-12-30) | Was a server-side proxy for M3U8 manifests/segments; route deleted and covered by a 404 E2E. |
| M3U Parser | `src/lib/iptv-sources/m3u-parser.ts` (NEW) | Extracted shared M3U8 parsing logic (duplicated across iptv-org.ts, free-tv.ts, legal-plus.ts). |
| Source Name | `src/lib/iptv-sources/source-policy.ts` | Single source of truth. Remove duplicates from `index.ts` and `page.tsx`. |

## Data Flow

### Playback Flow (Historical — before T2 removal)

```
User selects channel
  → /api/iptv/channels returns list with streamUrls pointing to /api/stream/[channelId]
  → HLS.js loads manifest via /api/stream/[channelId]
    → Proxy fetches external M3U8 with source headers
    → Proxy returns manifest to browser (video/mp2g or application/vnd.apple.mpegurl)
    → Proxy caches manifest in memory (60s TTL)
  → On HLS error → classifyHlsFailure() → reportBrokenChannel() → try alternatives
    → Alternatives prioritized by reliability score + health status
```

### Recording Flow (After Integration)

```
User clicks "Record"
  → POST /api/dvr/schedule → creates RecordingSchedule (status: pending)
  → Recorder worker (poll every 60s) picks up pending schedules
    → Checks concurrency limit (max 3 active FFmpeg)
    → Spawns FFmpeg with h264_nvenc → falls back to libx264 on init failure
    → Updates RecordedMedia status in DB on completion
    → On completion → marks Completed, updates schedule status
```

### Server Startup

```
bun run dev
  → Next.js loads server modules
    → src/lib/recorder/worker.ts top-level: startRecorderWorker()
    → src/lib/epg/daemon.ts top-level: startEpgSync()
    → HTTP server begins accepting connections
  → On SIGTERM/SIGINT (process exit)
    → stopRecorderWorker() kills active FFmpeg processes gracefully
    → stopEpgSync() stops node-cron
```

## Improvements by Category

### Reliability

1. **Fix `parseM3U` ID generation** — Deterministic IDs based on `channelName + source` hash instead of `Math.random()`. Affects `iptv-org.ts`, `free-tv.ts`, `legal-plus.ts`. Fixes favorites, history, and reliability tracking breaking on page reload.

2. **Fix DB column name mismatch** in `attachChannelState()` — Query `lastStatus`/`lastErrorType` (actual DB columns) instead of `healthStatus`/`healthErrorType`. Fixes the "Channel Availability Warning" banner from ever showing soft-disabled state from the DB.

3. **Use health data at playback time** — On HLS error, prioritize alternative sources from sources with better health scores instead of using a flat alternatives list order.

4. **Add recording concurrency limit** — Cap at 3 simultaneous FFmpeg processes (from current unbounded). Prevents server overload when many recordings start at once.

### Architecture

1. **Daemon-as-utility-module pattern** — `mini-services/*.ts` became `src/lib/recorder/worker.ts` and `src/lib/epg/daemon.ts`. They export `start()`/`stop()` lifecycle functions and are imported as side effects in `server.ts`.

2. **Stream proxy route** (`/api/stream/[channelId]`) — Server-side proxy for external M3U8 URLs. Enables geo-aware routing, custom HTTP headers, manifest caching, and access logging.

3. **Standalone daemon scripts removed** from `package.json` scripts. The new `dev` and `start` scripts both use `bun server.ts` as the single entry point.

4. **Remove `InMemoryStorage`** (step 2 in a referenced task) — entirely unused in production; dead code.

### Security

1. **Remove hardcoded `NEXTAUTH_SECRET` fallback** — Throw at startup if `NEXTAUTH_SECRET` is not set instead of using `"supersecret-dev-secret"`.

2. **Remove demo credentials from login error message** — `demo@example.com / password` in error message should be removed.

3. **Fix health probe secret comparison** — Use `crypto.timingSafeEqual` instead of `===` to prevent timing attacks on the health probe endpoint.

4. **Authenticate `POST /api/reliability`** — The broken channel report endpoint currently accepts requests without authentication. Add auth requirement.

5. **Protect `public/recordings/`** — Either move recordings outside `public/` (serve only through `/api/dvr/playback/[id]` route which already auth-checks), or add `next.config.ts` middleware that blocks direct access to the recordings directory.

### Maintainability

1. **Extract shared M3U parsing** — The identical `#EXT-X-STREAM-INF` and `#EXTINF` regex parsing duplicated in `iptv-org.ts`, `free-tv.ts`, and `legal-plus.ts` → extracted to `src/lib/iptv-sources/m3u-parser.ts`.

2. **Consolidate `getSourceName`** — Three separate copies in `source-policy.ts`, `index.ts`, and `page.tsx` → single source in `source-policy.ts`.

3. **Break up `page.tsx` (1784 lines)** — Extract into client components:
   - `src/app/player/VideoPlayer.tsx` — The hls.js player with all controls
   - `src/app/player/ChannelList.tsx` — Channel sidebar with filters
   - `src/app/player/DvrTimeline.tsx` — DVR window UI
   - `src/app/player/RecordingManagement.tsx` — Recording scheduling UI

4. **Prune `InMemoryStorage`** — Unused dead code across all API routes.

## What's Explicitly Out of Scope

- Object storage (S3/MinIO) for recordings — local files are fine for this scale
- BullMQ for job queue — a simple in-flight set + Prisma status tracking is sufficient for single-digit concurrent users
- WebSocket real-time updates — polling on the frontend (5s intervals) works for demo/hobby scale
- Admin dashboard separation (`admin-dashboard/`) — out of scope
- Adaptive bitrate transcoding for recordings — MP4 direct serve is fine

## Verification

### Testing the Integration

1. `bun run dev` starts everything — recorder worker and EPG sync run alongside Next.js, no separate processes needed
2. `curl http://localhost:1919/api/stream/us` (or similar) returns a proxied manifest with correct headers
3. `POST /api/reliability` is rejected with 401 when unauthenticated
4. `POST /api/dvr/schedule` is followed by a recording being picked up by the worker within 60s
5. `bun run db:push` still works without breaking the new code
6. Channel IDs remain stable across page reloads (deterministic IDs)
7. `GET /api/iptv/channels` returns correct health status from DB (column name fix)

### Manual Checks

- Verify FFmpeg is limited to 3 concurrent processes: start 5 recordings simultaneously and check only 3 FFmpeg processes run
- Verify health probe secret uses constant-time comparison: inspect the health probe route code
- Verify no demo credentials appear in any error messages: search for `demo@` and `password` in the codebase
- Verify recordings directory is not publicly accessible: try accessing `/recordings/xxx.mp4` directly and confirm it's blocked
