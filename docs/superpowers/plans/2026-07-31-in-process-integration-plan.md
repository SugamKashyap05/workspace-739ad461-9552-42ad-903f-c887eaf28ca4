# In-Process Integration Implementation Plan

> **Status note (2026-12-30):** The `/api/stream/[channelId]` proxy proposed in this plan was removed in remediation T2 (commit `1d55389`); playback uses the existing source streams. The recorder/EPG in-process architecture remains implemented. Treat the proxy sections as historical.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** All streaming workers (FFmpeg recorder, EPG sync) start with `bun run dev` in a single Next.js process. Bugs fixed, security hardened, duplicated code extracted, `page.tsx` broken up, dead code removed.

**Architecture:** `mini-services/` daemons become utility modules (`src/lib/recorder/worker.ts`, `src/lib/epg/daemon.ts`) exporting `start()`/`stop()` functions. They're imported at the top of a new `server.ts` entry point via side effects. The Next.js dev server manages both HTTP requests and background workers in one process. A stream proxy route (`/api/stream/[channelId]`) serves M3U8 manifests server-side with proper headers, replacing the current raw-M3U8-passthrough model.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Prisma/SQLite, node-cron, FFmpeg (CLI), HLS.js (client-side)

---

## Global Constraints

- `bun run dev` starts everything — no separate `node mini-services/*.ts` commands
- Single PrismaClient singleton via `src/lib/db.ts` globalThis pattern
- Worker processes share the server event loop (FFmpeg spawns are separate OS processes managed by `child_process.spawn`)
- No standalone daemon processes after this plan
- All DB writes go through Prisma (InMemoryStorage removed entirely)
- `package.json` scripts must not reference `mini-services/` files directly
- `public/recordings/` directory must not serve files directly — authenticated routes only
- `server.ts` entry point becomes the sole `dev`/`start` command

---

### Task 1: Extract Shared M3U Parser and Fix Deterministic IDs

**Files:**
- Create: `src/lib/iptv-sources/m3u-parser.ts`
- Modify: `src/lib/iptv-sources/iptv-org.ts` (lines 53–117)
- Modify: `src/lib/iptv-sources/free-tv.ts` (lines 49–105)
- Modify: `src/lib/iptv-sources/legal-plus.ts` (lines 77–127)
- Test: Run `npx tsc --noEmit` and verify channel IDs are stable across reloads

**Interfaces:**
- Consumes: Raw M3U string, `IPTVSource` enum value
- Produces: `ExtendedChannel[]` with deterministic IDs of format `{source}-{tvgId}` or `{source}-{hash(channelName+source)}`
- Shared types: `ExtendedChannel` from `@/lib/iptv-sources/types.ts`

- [ ] **Step 1: Create `src/lib/iptv-sources/m3u-parser.ts`**

Create the shared parser with deterministic ID generation:

```typescript
import type { IPTVSource, ExtendedChannel } from './types';

function hashString(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, '0');
}

export function parseM3U(content: string, source: IPTVSource): ExtendedChannel[] {
  const channels: ExtendedChannel[] = [];
  let currentChannel: Partial<ExtendedChannel> | null = null;

  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (line.startsWith('#EXTINF:')) {
      const nameMatch = line.match(/,\s*(.+)$/);
      const tvgIdMatch = line.match(/tvg-id="([^"]+)"/);
      const logoMatch = line.match(/tvg-logo="([^"]+)"/);
      const countryMatch = line.match(/tvg-country="([^"]+)"/);
      const languageMatch = line.match(/tvg-language="([^"]+)"/);
      const groupMatch = line.match(/group-title="([^"]+)"/);

      currentChannel = {
        name: nameMatch ? nameMatch[1].trim() : 'Unknown',
        tvgId: tvgIdMatch ? tvgIdMatch[1] : undefined,
        logo: logoMatch ? logoMatch[1] : undefined,
        country: countryMatch ? countryMatch[1] : undefined,
        language: languageMatch ? languageMatch[1] : undefined,
        category: groupMatch ? groupMatch[1] : undefined,
        source,
      };
    } else if (line && !line.startsWith('#') && currentChannel?.name) {
      const id = currentChannel.tvgId
        ? `${source}-${currentChannel.tvgId}`
        : `${source}-${hashString(currentChannel.name + source)}`;

      channels.push({
        id,
        name: currentChannel.name,
        url: line,
        logo: currentChannel.logo,
        country: currentChannel.country,
        language: currentChannel.language,
        category: currentChannel.category,
        source,
        tvgId: currentChannel.tvgId,
      } as ExtendedChannel);

      currentChannel = null;
    }
  }

  return channels;
}
```

- [ ] **Step 2: Refactor `iptv-org.ts` to use the shared parser**

Remove the `parseM3U` function (lines 53–117). Replace all calls to the local `parseM3U(content, source)` with `parseM3U(content, source)` imported from `./m3u-parser`. Update the import statement at the top of the file. The `fetchIptvOrgChannels()` function should call `parseM3U()` from the shared parser instead of the local copy.

- [ ] **Step 3: Refactor `free-tv.ts` to use the shared parser**

Remove the `parseM3U` function (lines 49–105). Replace with `import { parseM3U } from './m3u-parser'`. Delete the local `fetchFreeTvChannels`-level URL-to-channel conversion logic that was duplicated. The `URLHashFallback` logic can be deleted since the shared parser uses deterministic hashing.

- [ ] **Step 4: Refactor `legal-plus.ts` to use the shared parser**

Remove the `parseM3U` function (lines 77–127). Replace with `import { parseM3U } from './m3u-parser'`. Delete the local duplicate parsing logic.

- [ ] **Step 5: Remove `world-iptv.ts` dead-feeling code**

`world-iptv.ts` is never called by `fetchChannels()` (the `source === 'world-iptv'` case throws at runtime). Remove it entirely from the `mini-services/` area. If the file has type definitions needed by other files, move only the `IPTVSource` type-extension to `types.ts`.

- [ ] **Step 6: Run TypeScript to verify no compile errors**

Run: `npx tsc --noEmit 2>&1 | grep -E "iptv-org|free-tv|legal-plus|m3u-parser" | head -20`
Expected: No TypeScript errors

- [ ] **Step 7: Verify deterministic IDs are stable**

Create a quick test: take one channel line from a real M3U playlist and parse it with `parseM3U()`. Run it twice — the ID must be identical both times (no `Math.random()` or `Buffer.from(...).toString('base64')`).

- [ ] **Step 8: Commit**

```bash
git add src/lib/iptv-sources/m3u-parser.ts src/lib/iptv-sources/iptv-org.ts src/lib/iptv-sources/free-tv.ts src/lib/iptv-sources/legal-plus.ts src/lib/iptv-sources/world-iptv.ts
git commit -m "refactor: extract shared M3U parser and fix deterministic channel IDs"
```

---

### Task 2: Consolidate getSourceName

**Files:**
- Modify: `src/lib/iptv-sources/index.ts` (lines 124–126 — remove duplicate)
- Modify: `src/app/page.tsx` (line 741 + all 9 usage sites: 393, 1033, 1074, 1195, 1444, 1538, 1616, 1757)
- Keep: `src/lib/iptv-sources/source-policy.ts` (lines 16–27) as single canonical source

**Interfaces:**
- Consumes: `IPTVSource` enum from `@/lib/iptv-sources/types`
- Produces: Human-readable source name string — use `getLegacyAwareSourceName()` from source-policy.ts everywhere

- [ ] **Step 1: Remove `getSourceName` wrapper from `index.ts`**

Delete lines 124–126 of `src/lib/iptv-sources/index.ts` (the thin wrapper `export function getSourceName() { return getLegacyAwareSourceName(source); }`). The canonical function `getLegacyAwareSourceName()` in `source-policy.ts` stays.

- [ ] **Step 2: Replace local `getSourceName` in `page.tsx`**

In `src/app/page.tsx`:
1. Remove the local `const getSourceName = (source: IPTVSource): string => { ... }` function at line 741 (~10 lines)
2. Add to the existing import line: add `getLegacyAwareSourceName` to the import from `@/lib/iptv-sources/source-policy`
3. Replace all 9 call sites of `getSourceName(x)` with `getLegacyAwareSourceName(x)`:
   - Line 393: `getSourceName(nextSource)` → `getLegacyAwareSourceName(nextSource)`
   - Line 1033: `getSourceName(selectedChannel.alternatives[0].source)` → `getLegacyAwareSourceName(selectedChannel.alternatives[0].source)`
   - Line 1074: `getSourceName(getCurrentSource())` → `getLegacyAwareSourceName(getCurrentSource())`
   - Line 1195: `getSourceName(alt.source)` → `getLegacyAwareSourceName(alt.source)`
   - Line 1444: `getSourceName(channel.source)` → `getLegacyAwareSourceName(channel.source)`
   - Line 1538: `getSourceName(fav.channelSource)` → `getLegacyAwareSourceName(fav.channelSource)`
   - Line 1616: `getSourceName(hist.channelSource)` → `getLegacyAwareSourceName(hist.channelSource)`
   - Line 1757: `getSourceName(selectedSource)` → `getLegacyAwareSourceName(selectedSource)`

- [ ] **Step 3: Run TypeScript to verify no compile errors**

Run: `npx tsc --noEmit 2>&1 | grep -E "page.tsx|source-policy|index.ts" | head -20`
Expected: No errors

- [x] **Step 4: Commit**

```bash
git add src/lib/iptv-sources/index.ts src/app/page.tsx
git commit -m "refactor: consolidate getSourceName into single source in source-policy.ts"
```

---

### Task 3: Fix DB Column Name Mismatch in attachChannelState

**Files:**
- Modify: `src/app/api/iptv/channels/route.ts` (the `attachChannelState` function ~lines 8–85)

**Interfaces:**
- Consumes: Prisma `ChannelHealth` records with fields `lastStatus`, `lastErrorType`, `isSoftDisabled`, `lastProbeAt` (not `healthStatus`, `healthErrorType`)
- Produces: Channel objects with correct health/stats data attached, enabling the "Channel Availability Warning" banner to function

- [ ] **Step 1: Fix the `channelHealth` query field names in `attachChannelState()`**

In `src/app/api/iptv/channels/route.ts`, find the `attachChannelState` function and change:

```typescript
// BEFORE (wrong column names — produces undefined values):
const channelHealth = await prisma.channelHealth.findMany({
  where: { ... },
  select: { channelId: true, channelSource: true, healthStatus: true, healthErrorType: true, isSoftDisabled: true, lastProbeAt: true },
});

// AFTER (correct column names — returns real values):
const channelHealth = await prisma.channelHealth.findMany({
  where: { ... },
  select: { channelId: true, channelSource: true, lastStatus: true, lastErrorType: true, isSoftDisabled: true, lastProbeAt: true },
});
```

Also fix the spread: `...(channelHealth || {})` now correctly produces `lastStatus` and `lastErrorType` values.

- [ ] **Step 2: Verify the fix works end-to-end**

Run: `curl -s http://localhost:1919/api/iptv/channels?country=us | python3 -c "
import sys, json
data = json.load(sys.stdin)
for ch in data[:3]:
    print(f\"{ch['name']}: lastStatus={ch.get('lastStatus')}, isSoftDisabled={ch.get('isSoftDisabled')}\")
"`
Expected: `lastStatus` shows a real value (`healthy`, `failed`, `unknown`, `unverified`) rather than `undefined`

- [ ] **Step 3: Commit**

```bash
git add src/app/api/iptv/channels/route.ts
git commit -m "fix: correct DB column names in attachChannelState (healthStatus→lastStatus, healthErrorType→lastErrorType)"
```

---

### Task 4: Remove InMemoryStorage Dead Code

**Files:**
- Delete: `src/lib/in-memory-storage.ts`
- Verify no imports reference it anywhere

**Interfaces:**
- None — this task removes entirely unused dead code

- [ ] **Step 1: Verify no imports of InMemoryStorage exist**

Run: `grep -rn "InMemoryStorage\|in-memory-storage\|from.*in-memory" src/`
Expected: Only the definition file itself appears (no imports)

- [ ] **Step 2: Delete `src/lib/in-memory-storage.ts`**

```bash
rm src/lib/in-memory-storage.ts
```

- [ ] **Step 3: Run TypeScript to verify no compile errors**

Run: `npx tsc --noEmit 2>&1 | grep -i "InMemoryStorage\|inMemory\|in-memory" | head -10`
Expected: No errors (file is only a class definition with no external imports)

- [ ] **Step 4: Run existing API routes to verify they still work**

Run: `curl -s http://localhost:1919/api/iptv/channels?country=us | python3 -c "import sys,json; print(len(json.load(sys.stdin)), 'channels')"`
Expected: Channel count without errors

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "remove: delete unused InMemoryStorage (dead code)"
```

---

### Task 5: Security Hardening Suite

**Files:**
- Modify: `src/lib/auth.ts` (line 86)
- Modify: `src/components/auth/LoginForm.tsx` (line 40)
- Modify: `src/app/api/internal/health-probe/route.ts` (lines 4–12)
- Modify: `src/app/api/reliability/route.ts` (`POST` handler ~line 59)
- Modify: `next.config.ts` (add middleware blocking `public/recordings/`)
- Create: `src/middleware.ts` (Next.js middleware for blocking recordings directory)

**Interfaces:**
- `POST /api/reliability` — now requires authentication via NextAuth session
- Health probe endpoint — uses `crypto.timingSafeEqual` for constant-time secret comparison
- Auth config — throws at runtime if `NEXTAUTH_SECRET` is not set
- Login error — no longer reveals demo account details
- Recordings directory — not served as static files; only accessible via authenticated API route

- [ ] **Step 1: Remove hardcoded `NEXTAUTH_SECRET` fallback in `src/lib/auth.ts`**

Change line 86 from:
```typescript
secret: process.env.NEXTAUTH_SECRET || "supersecret-dev-secret",
```
to:
```typescript
secret: process.env.NEXTAUTH_SECRET!,
```

And above the `authOptions` export (before `export const authOptions`), add a runtime check:

```typescript
if (!process.env.NEXTAUTH_SECRET) {
  throw new Error(
    'NEXTAUTH_SECRET environment variable is required. ' +
    'Set it to a cryptographically random string (>=32 characters).'
  );
}
```

- [ ] **Step 2: Remove demo credentials from login error message in `LoginForm.tsx`**

Change line 40 from:
```typescript
setError('Invalid credentials. For demo, check the console or use demo@example.com / password.');
```
to:
```typescript
setError('Invalid credentials. Please try again.');
```

- [ ] **Step 3: Fix health probe timing attack in `src/app/api/internal/health-probe/route.ts`**

Replace the `isAuthorized` function (lines 4–13):

```typescript
// BEFORE:
import { NextRequest, NextResponse } from 'next/server';

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.HEALTH_PROBE_SECRET;
  const provided = req.headers.get('x-health-probe-secret');
  if (!expected || !provided) return false;
  return provided === expected;
}
```

```typescript
// AFTER:
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.HEALTH_PROBE_SECRET;
  const provided = req.headers.get('x-health-probe-secret');
  if (!expected || !provided) return false;
  const expectedBuf = Buffer.from(expected);
  const providedBuf = Buffer.from(provided);
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
```

Add `import crypto from 'crypto';` at the top of the file.

- [ ] **Step 4: Authenticate `POST /api/reliability` and remove unauthenticated reports**

In `src/app/api/reliability/route.ts`, add session check to `POST()`:

```typescript
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';

export async function POST(request: Request) {
  // NEW: Require authentication for broken channel reports
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  //Existing logic below (body parsing, validation, etc.)
  // ...

  // Remove the SYSTEM_AUTO / userId: null path — all reports must be attributed to a user
  const userId = session.user.id;
  // ... rest of the logic with userId guaranteed to be set
}
```

Also update `GET()` if it exposes user-specific data — add session check there too.

- [ ] **Step 5: Protect `public/recordings/` directory**

Move recordings storage outside the `public/` directory so they cannot be accessed via direct URL:

1. Create `src/middleware.ts` at project root:

```typescript
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Block direct access to recordings directory in public/
export function middleware(request: NextRequest) {
  const url = request.nextUrl.pathname;

  // Block any direct access to /recordings/ — all recorded media must go through /api/dvr/playback/[id]
  if (url.startsWith('/recordings/') || url.startsWith('/public/recordings/')) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/recordings/:path*'],
};
```

2. Change the recording file paths in `src/lib/recorder/worker.ts` (Task 6) and `src/app/api/dvr/schedule/route.ts` to save to a non-public directory like `data/recordings/` instead of `public/recordings/`.

3. Update `next.config.ts` to ensure the build output doesn't include `public/recordings/`:

```typescript
// In next.config.ts, add to the webpack config (existing)( line ~11):
config.externals = config.externals || [];
// The watchedDb config should already ignore .db files; add recordings dir to ignore
```

Actually, simpler: just rely on the middleware redirect for now, and move the storage path in Task 6/Task 7.

- [ ] **Step 6: Verify all security changes compile**

Run: `npx tsc --noEmit 2>&1 | grep -E "auth|reliability|health-probe|middleware" | head -10`
Expected: No errors

- [ ] **Step 7: Commit**

```bash
git add src/lib/auth.ts src/components/auth/LoginForm.tsx src/app/api/internal/health-probe/route.ts src/app/api/reliability/route.ts src/middleware.ts
git commit -m "security: remove hardcoded secrets, authenticate reliability endpoint, fix timing attack on health probe, protect recordings directory"
```

---

### Task 6: Move Recorder Daemon to Integrated Worker

**Files:**
- Create: `src/lib/recorder/worker.ts`
- Delete: `mini-services/recorder-daemon.ts`
- Modify: `src/app/api/dvr/playback/[id]/route.ts` (update file path reference if changed from `public/recordings/`)

**Interfaces:**
- `startRecorderWorker(): () => void` — starts polling `RecordingSchedule` every 60s via `setInterval`. Returns a cleanup function.
- Internal concurrency limit: max 3 simultaneous FFmpeg processes via a `Set<string>` tracking in-flight jobs.
- All state (recording status, FFmpeg metadata) tracked exclusively in DB via Prisma.
- FFmpeg output directory: `data/recordings/` (not `public/recordings/`)
- H264 NVENC with automatic fallback to libx264 on init failure.

- [ ] **Step 1: Create `src/lib/recorder/worker.ts`**

Move the logic from `mini-services/recorder-daemon.ts` with these changes:

1. Use `import { PrismaClient } from '@prisma/client'` and reuse the global PrismaClient from `@/lib/db` (not creating a new instance)
2. Replace `require('node-cron')` with `import cron from 'node-cron'`
3. Export `startRecorderWorker(): () => void` that:
   - Creates `data/recordings/` dir if missing
   - Sets up `setInterval(checkSchedules, 60000)` (use `setInterval` directly — no external cron dependency needed for internal polling)
   - Calls `checkSchedules()` immediately for initial sync
   - Returns a cleanup function that clears the interval and kills in-flight FFmpeg processes
4. Export `stopRecorderWorker()` that kills all active FFmpeg children
5. Add `const MAX_CONCURRENT_FFMPEG = 3` and `const inFlight = new Set<string>()`
6. Change `RECORDINGS_DIR` from `path.join(process.cwd(), 'public', 'recordings')` to `path.join(process.cwd(), 'data', 'recordings')`
7. Keep all existing FFmpeg spawn logic, NVENC→libx264 fallback, and orphaned process reconciliation intact
8. Remove `wmic process` / `ps aux` process lookup for Windows/Mac — this is unreliable; instead track processes via the `inFlight` Set

```typescript
import { db } from '@/lib/db';
import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';

const MAX_CONCURRENT_FFMPEG = 3;
const RECORDINGS_DIR = path.join(process.cwd(), 'data', 'recordings');
const activeProcesses = new Map<string, ChildProcess>();

export function startRecorderWorker(): () => void {
  if (!fs.existsSync(RECORDINGS_DIR)) {
    fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
  }

  // Reconcile startup state (orphaned recordings)
  reconcileStartup();

  // Poll every minute
  const interval = setInterval(checkSchedules, 60_000);
  checkSchedules(); // Initial check

  console.log('[Recorder Worker] Started (max concurrent:', MAX_CONCURRENT_FFMPEG + ')');

  return () => {
    clearInterval(interval);
    stopAllActiveRecordings();
  };
}

export function stopRecorderWorker() {
  stopAllActiveRecordings();
  console.log('[Recorder Worker] Stopped.');
}
```

For the rest of the file (schedule checking, FFmpeg spawning, orphan reconciliation), keep the existing logic from `recorder-daemon.ts` intact, with these changes:
- Remove `wmic process` / `ps aux` process checks — use `activeProcesses` Map instead
- The `checkSchedules` function checks `inFlight.size < MAX_CONCURRENT_FFMPEG` before starting new recordings
- Update `filePath` to save to `data/recordings/` not `public/recordings/`
- The DB status updates stay the same

- [ ] **Step 2: Delete `mini-services/recorder-daemon.ts`**

```bash
rm mini-services/recorder-daemon.ts
```

- [ ] **Step 3: Update `src/app/api/dvr/playback/[id]/route.ts` if file paths changed**

Verify the playback route reads the file path from the DB record (which is now `data/recordings/...`). The playback route uses `media.filePath` from the DB, so as long as the path stored in DB is correct, no code changes needed. Run:

```bash
grep -n "filePath\|recordings" src/app/api/dvr/playback/\[id\]/route.ts
```
Expected: `filePath` is read from DB record — no hardcoded path — no changes needed.

- [ ] **Step 4: TypeScript check**

Run: `npx tsc --noEmit 2>&1 | grep -E "recorder|worker" | head -10`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add src/lib/recorder/worker.ts mini-services/recorder-daemon.ts
git commit -m "refactor: move recorder daemon to integrated worker at src/lib/recorder/worker.ts"
```

---

### Task 7: Move EPG Sync to Integrated Worker

**Files:**
- Create: `src/lib/epg/daemon.ts`
- Delete: `mini-services/epg-sync.ts`

**Interfaces:**
- `startEpgSync(): () => void` — starts a `node-cron` schedule (nightly 3 AM) and runs an initial sync immediately. Returns a cleanup function.
- `stopEpgSync(): void` — stops the cron job
- Uses shared PrismaClient from `@/lib/db` (no new instance)
- Paths reference `data/recordings/` not `public/recordings/`

- [ ] **Step 1: Create `src/lib/epg/daemon.ts` from `mini-services/epg-sync.ts`**

Move the EPG sync logic with these changes:

1. Import PrismaClient from `@/lib/db` (not creating a new instance) so it shares the singleton
2. Use `import cron from 'node-cron'` as before
3. Export `startEpgSync()` that schedules the cron job and runs initial sync
4. Export `stopEpgSync()` that stops the cron job
5. Change `RECORDINGS_DIR` references from `public/recordings/` to `data/recordings/`
6. Keep all existing XMLTV fetch/parse/cleanup logic intact
7. Import `parseXmlDate` from `@/lib/epg` if the existing logic is still needed, or keep the internal `parseXMLTVDate` function as-is

```typescript
import cron from 'node-cron';
import { XMLParser } from 'fast-xml-parser';
import fs from 'fs';
import path from 'path';
import { unzipSync } from 'zlib';
import { db } from '@/lib/db';

const XMLTV_URL = process.env.EPG_XMLTV_URL || 'https://i.mjh.nz/PlutoTV/us.xml.gz';
const RETENTION_DAYS = parseInt(process.env.RECORDING_RETENTION_DAYS || '14', 10);
const RECORDINGS_DIR = path.join(process.cwd(), 'data', 'recordings');

export function startEpgSync(): () => void {
  // Run immediately on startup
  syncEpg().catch(console.error);
  cleanupOldRecordings().catch(console.error);

  // Schedule nightly at 3 AM
  const task = cron.schedule('0 3 * * *', async () => {
    await syncEpg();
    await cleanupOldRecordings();
  });

  console.log('[EPG Sync Worker] Started (nightly at 3 AM)');

  return () => {
    task.stop();
    console.log('[EPG Sync Worker] Stopped.');
  };
}

export function stopEpgSync() {
  // The task.stop() is called via the cleanup function from startEpgSync()
}

// ... rest of syncEpg() and cleanupOldRecordings() functions remain unchanged
```

- [ ] **Step 2: Delete `mini-services/epg-sync.ts`**

```bash
rm mini-services/epg-sync.ts
```

- [ ] **Step 3: TypeScript check**

Run: `npx tsc --noEmit 2>&1 | grep -E "epg|daemon" | head -10`
Expected: No errors

- [x] **Step 4: Commit**

```bash
git add src/lib/epg/daemon.ts mini-services/epg-sync.ts
git commit -m "refactor: move EPG sync daemon to integrated worker at src/lib/epg/daemon.ts"
```

---

### Task 8: Add Stream Proxy API Route

**Files:**
- Create: `src/app/api/stream/[channelId]/route.ts` (NEW)

**Interfaces:**
- `GET /api/stream/[channelId]` — proxies the M3U8 manifest to the browser
- Query param `?quality=720` (optional) — not used yet, reserved for future quality selection
- Sets `Content-Type: application/vnd.apple.mpegurl` header
- Caches manifests in memory with `60_000ms` (60s) TTL to reduce external requests
- Adds source-specific HTTP headers (referer, user-agent) based on the channel's `source` field
- On error (stream unavailable), returns HTTP 502 with error JSON
- Also handles direct video files (non-M3U8 URLs) by passing them through with appropriate content type

- [ ] **Step 1: Create the stream proxy route**

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

const manifestCache = new Map<string, { content: string; timestamp: number }>();
const CACHE_TTL = 60_000; // 60 seconds

const SOURCE_HEADERS: Record<string, Record<string, string>> = {
  'iptv-org': { 'User-Agent': 'Mozilla/5.0' },
  'free-tv': { 'User-Agent': 'Mozilla/5.0' },
  'legal-plus': { 'User-Agent': 'IPTV-Player', 'Referer': 'https://iptv-org.github.io/' },
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ channelId: string }> }
) {
  const { channelId } = await params;

  // Find the channel by ID
  const channel = await db.channel.findUnique({
    where: { id: channelId },
  });

  if (!channel?.streamUrl) {
    return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
  }

  const streamUrl = channel.streamUrl;

  // Check cache for M3U8 manifests
  if (streamUrl.endsWith('.m3u8') || streamUrl.includes('.m3u8')) {
    const cached = manifestCache.get(streamUrl);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return new NextResponse(cached.content, {
        headers: {
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Cache-Control': 'public, max-age=60',
        },
      });
    }

    // Fetch manifest from source with appropriate headers
    const sourceHeaders = SOURCE_HEADERS[channel.source] || { 'User-Agent': 'Mozilla/5.0' };

    try {
      const response = await fetch(streamUrl, {
        headers: sourceHeaders,
        next: { revalidate: 60 },
      });

      if (!response.ok) {
        return NextResponse.json({ error: 'Stream unavailable' }, { status: response.status });
      }

      const content = await response.text();
      manifestCache.set(streamUrl, { content, timestamp: Date.now() });

      return new NextResponse(content, {
        headers: {
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Cache-Control': 'public, max-age=60',
        },
      });
    } catch (error) {
      return NextResponse.json({ error: 'Failed to proxy stream' }, { status: 502 });
    }
  }

  // For non-M3U8 URLs, redirect directly (legacy passthrough for direct video files)
  return NextResponse.redirect(new URL(streamUrl, request.url));
}
```

- [ ] **Step 2: TypeScript check**

Run: `npx tsc --noEmit 2>&1 | grep -E "stream/.route" | head -10`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/app/api/stream/\[channelId\]/route.ts
git commit -m "feat: add server-side stream proxy route for M3U8 manifests"
```

---

### Task 9: Create server.ts Entry Point and Wire Worker Lifecycle

**Files:**
- Create: `server.ts` (project root)
- Modify: `package.json` scripts (`dev`, `build`, `start`)

**Interfaces:**
- `server.ts` starts BOTH background workers AND the Next.js HTTP server
- Background workers are imported as side effects at the top of `server.ts`
- `SIGINT`/`SIGTERM` handlers call worker cleanup functions
- Process exit logs show all workers stopped gracefully

- [ ] **Step 1: Create `server.ts` at project root**

```typescript
// server.ts — single entry point that starts Next.js + all background workers
import { startRecorderWorker } from './src/lib/recorder/worker';
import { startEpgSync } from './src/lib/epg/daemon';
import { execSync } from 'child_process';

// Start background workers
const stopRecorder = startRecorderWorker();
const stopEpg = startEpgSync();

// Graceful shutdown
const shutdown = (signal: string) => {
  console.log(`\n[Server] Received ${signal}, shutting down...`);
  stopRecorder();
  stopEpg();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Start Next.js dev server
const port = parseInt(process.env.PORT || '1919', 10);

try {
  execSync(`npx next dev -p ${port} --webpack`, {
    stdio: 'inherit',
    env: { ...process.env, PORT: String(port) },
  });
} catch (error) {
  console.error('[Server] Next.js server exited with error:', error);
  stopRecorder();
  stopEpg();
  process.exit(1);
}
```

- [ ] **Step 2: Update `package.json` scripts**

Change the `dev` script from:
```json
"dev": "next dev -p 1919 --webpack"
```
to:
```json
"dev": "bun run server.ts"
```

Wait — `bun run server.ts` uses Bun's TypeScript runner which works directly. But Next.js internally calls `npx next dev`. The `server.ts` approach above uses `execSync` to shell out which works but feels hacky. A better approach:

**Alternative: use `next` programmatically (cleaner approach)**

Replace `server.ts` with:

```typescript
import { startRecorderWorker } from './src/lib/recorder/worker';
import { startEpgSync } from './src/lib/epg/daemon';
import next from 'next';

const stopRecorder = startRecorderWorker();
const stopEpg = startEpgSync();

const shutdown = (signal: string) => {
  console.log(`\n[Server] Received ${signal}, shutting down...`);
  stopRecorder();
  stopEpg();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

const port = parseInt(process.env.PORT || '1919', 10);
const app = next({ dev: process.env.NODE_ENV !== 'production', port });

app.prepare()
  .then(() => {
    const handle = app.getRequestHandler();
    const http = require('http');
    const server = http.createServer(handle);
    server.listen(port, () => {
      console.log(`[Server] Next.js running on port ${port} with workers started`);
    });
  })
  .catch((err: Error) => {
    console.error('[Server] Failed to start:', err);
    stopRecorder();
    stopEpg();
    process.exit(1);
  });
```

Update `package.json`:
```json
"dev": "bun run server.ts",
"build": "next build",
"start": "NODE_ENV=production bun run server.ts",
```
Note: `--webpack` flags from original dev/start scripts are dropped since we're using `next()` programmatically; webpack config stays in `next.config.ts`.

- [ ] **Step 3: TypeScript check**

Run: `npx tsc --noEmit server.ts 2>&1 | head -20`
Expected: Check that server.ts compiles (may have type issues with `next()` programmatic API — fix any errors)

- [ ] **Step 4: Test `bun run dev` starts everything**

Run: `bun run dev` and check logs for:
```
[Recorder Worker] Started
[EPG Sync Worker] Started (nightly at 3 AM)
[Server] Next.js running on port 1919
```
Expected: All three log lines appear, server starts and accepts connections

- [ ] **Step 5: Test worker lifecycle on shutdown**

While server is running, press `Ctrl+C`. Check logs for:
```
[Server] Received SIGINT, shutting down...
[Recorder Worker] Stopped.
[EPG Sync Worker] Stopped.
```
Expected: Clean shutdown with both workers stopped

- [ ] **Step 6: Commit**

```bash
git add server.ts package.json
git commit -m "feat: create server.ts entry point that starts workers alongside Next.js"
```

---

### Task 10: Break Up page.tsx Into Sub-Components

**Files:**
- Create: `src/app/player/VideoPlayer.tsx` (new client component)
- Create: `src/app/player/ChannelList.tsx` (new client component)
- Create: `src/app/player/DvrTimeline.tsx` (new client component)
- Create: `src/app/player/RecordingManagement.tsx` (new client component)
- Modify: `src/app/page.tsx` (1784→~300 lines after extraction)

**Interfaces:**
- `VideoPlayer` — receives `streamUrl`, `lowLatency`, `onError` props
- `ChannelList` — receives `channels`, `selectedChannel`, `onSelect`, filter props
- `DvrTimeline` — receives `dvrWindow`, `currentTime` props
- `RecordingManagement` — receives `schedules`, `onSchedule`, `onDelete` props

Note: This task is iterative — extract one sub-component at a time. Each sub-component's logic and state management is moved from `page.tsx` into its new file.

- [ ] **Step 1: Extract `VideoPlayer` component**

Identify all HLS player-related code in `page.tsx`:
- `useHlsPlayer()` hook usage (~50 lines around line 151-200)
- Player controls (mute, volume, fullscreen, seek) (~50 lines around line 169-197)
- SVG player UI elements with video tag
- Low-latency toggle logic

Create `src/app/player/VideoPlayer.tsx`:
```tsx
'use client';

import { useHlsPlayer } from '@/hooks/use-hls-player';
// ... extract player UI and HLS logic from page.tsx
```

- [ ] **Step 2: Extract `ChannelList` component**

Identify all channel list + sidebar + filter logic in `page.tsx`:
- Filter sidebar (source, country, category, language, region selectors)
- Channel list rendering
- Search logic
- Channel selection handler
- Reliability badge display

Create `src/app/player/ChannelList.tsx` with the extracted logic and make `page.tsx` use `<ChannelList .../>`.

- [ ] **Step 3: Extract `DvrTimeline` component**

DVR timeline UI section (around line 944-973 in page.tsx) into its own component.

- [ ] **Step 4: Extract `RecordingManagement` component**

Recording scheduling + tabs into their own component.

- [ ] **Step 5: Verify `page.tsx` compiles and renders**

Run: `npx tsc --noEmit 2>&1 | grep page.tsx | head -10`
Run: `curl -s http://localhost:1919/ | grep -o "IPTV Player\|Channel List\|DVR"` — Confirm page still renders

- [ ] **Step 6: Commit**

```bash
git add src/app/player/ src/app/page.tsx
git commit -m "refactor: break up page.tsx into VideoPlayer, ChannelList, DvrTimeline, RecordingManagement components"
```

---

### Task 11: Remove Standalone Daemon Files and Clean Up

**Files:**
- Delete: `mini-services/recorder-daemon.ts` (already deleted in Task 6, clean up empty dir)
- Delete: `mini-services/epg-sync.ts` (already deleted in Task 7, clean up empty dir)
- Modify: `package.json` — remove any remaining references to `mini-services/`

**Interfaces:**
- None — cleanup task

- [x] **Step 1: Remove empty `mini-services/` directory** — Done

```bash
rmdir mini-services 2>/dev/null || echo "Directory not empty or does not exist — check for remaining files"
```
Verify: `ls -la mini-services/` should produce "No such file or directory"

- [x] **Step 2: Remove `mini-services` references from `package.json`** — Done

Run: `grep "mini-services" package.json`
Expected: No output (all references already removed)

If any remain, remove them from the `scripts` section or elsewhere.

- [x] **Step 3: Remove CI/CD or documentation references** — Done

Search: `grep -rn "mini-services" . --include="*.md" --include="*.yml" --include="*.yaml" 2>/dev/null`
If found, update those references to point to the new `src/lib/recorder/` and `src/lib/epg/` paths.

- [x] **Step 4: Commit**

```bash
git add -A
git commit -m "cleanup: remove standalone mini-services directories and update references"
```

---

## Task Dependency Graph

```
Task 1 (M3U parser + deterministic IDs)
  └── Task 2 (getSourceName consolidation)  ← independent of Task 1
  └── Task 3 (DB column names)               ← independent of Task 1
        └── Task 4 (InMemoryStorage removal) ← independent
Task 5 (security hardening)                   ← independent
Task 6 (recorder worker)                      ← depends on Task 4 (recordings path change)
Task 7 (EPG sync worker)                      ← independent of Task 6
Task 8 (stream proxy route)                   ← depends on Task 1 (stable channel IDs)
Task 9 (server.ts + worker lifecycle)         ← depends on Tasks 6, 7
Task 10 (page.tsx decomposition)              ← depends on Task 8 (stream proxy established)
Task 11 (cleanup mini-services)               ← depends on Tasks 6, 7
```

**Recommended execution order:** Task 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11

All tasks are independently testable (following the TSDD pattern in the writing-plans skill).
