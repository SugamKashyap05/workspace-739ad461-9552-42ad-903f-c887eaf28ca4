# Recording Status Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix three recording bugs: auto-clear isRecording when FFmpeg finishes, unify recording indicators across channel list and video player, reduce recording start delay from 60s to 10s.

**Architecture:** Enhance the existing polling-based recording-status endpoint to return active schedule IDs. The Zustand store auto-clears `isRecording` when the current schedule leaves the active set on the next poll. The video player badge adds `recordingChannelIds` as a second signal so it reflects any active recording for the selected channel regardless of where it was initiated. The worker check interval is reduced to speed up schedule-to-recording startup.

**Tech Stack:** TypeScript, Next.js App Router, Zustand (with persist middleware), Prisma, FFmpeg child process

## Global Constraints
- No new database tables or migrations for Phase A
- The `/api/dvr/recording-status` endpoint is the existing integration point — no new WebSocket/SSR infrastructure
- The Zustand store uses `persist` middleware — `scheduleId` is the only persisted field currently
- All changes must be backward-compatible with existing DVR page stop/cancel functionality
- The `HEALTH_PROBE_SECRET` env var must remain set for health probe endpoint to work

---

## File Structure

- Modify: `src/app/api/dvr/recording-status/route.ts` — add `recordingScheduleIds` to response
- Modify: `src/stores/recording-store.ts` — auto-clear `isRecording` when active schedule finishes
- Modify: `src/lib/recorder/worker.ts` — reduce check interval from 60s to 10s
- Modify: `src/app/player/video-player.tsx` — show "Recording" when either `isRecording` or channel is in `recordingChannelIds`
- Modify: `src/app/player/recording-control.tsx` — accept optional `channelId` prop for per-channel accuracy
- Modify: `src/app/page.tsx` — pass `channelId` to `RecordingControl`

---

### Task 1: Auto-clear `isRecording` when FFmpeg finishes (A1)

**Files:**
- Modify: `src/app/api/dvr/recording-status/route.ts:1-7`
- Modify: `src/stores/recording-store.ts:22-33`

**Interfaces:**
- Consumes: `recordingChannelIds` (already returned by endpoint), `scheduleId` from store
- Produces: `recordingScheduleIds` in status response (derived from `activeProcesses` map keys); store auto-clears `isRecording` and `scheduleId` when the active schedule is no longer running

- [ ] **Step 1: Add `recordingScheduleIds` to the recording-status endpoint**

Using `Edit` tool on `src/app/api/dvr/recording-status/route.ts`, replace the entire file content with:

```typescript
import { NextResponse } from 'next/server';
import { activeRecordingChannelIds, activeProcesses } from '@/lib/recorder/worker';

export async function GET() {
  const channelIds = Array.from(activeRecordingChannelIds);
  const scheduleIds = Array.from(activeProcesses.keys());
  return NextResponse.json({ recordingChannelIds: channelIds, recordingScheduleIds: scheduleIds });
}
```

- [ ] **Step 2: Add auto-clear logic to the recording store polling callback**

Using `Edit` tool on `src/stores/recording-store.ts`, replace the entire `poll` function (lines 23-33) with:

```typescript
const poll = async () => {
  try {
    const res = await fetch('/api/dvr/recording-status');
    if (res.ok) {
      const data = await res.json();
      set((state) => {
        const next: Partial<RecordingState> = { recordingChannelIds: data.recordingChannelIds || [] };
        if (state.scheduleId && !data.recordingScheduleIds?.includes(state.scheduleId)) {
          next.isRecording = false;
          next.scheduleId = null;
        }
        return next;
      });
    }
  } catch {
    // Silently ignore fetch errors
  }
};
```

- [ ] **Step 3: Run the dev server and verify auto-clear works**

Start the dev server and test manually:
1. Schedule a recording for a channel
2. Verify the video player shows "Recording" with Stop button
3. Let the recording finish (or cancel from the DVR page)
4. Within 5 seconds (one poll cycle), the video player badge should clear to "Record"
5. Verify the channel list red dot also disappears within 5 seconds

- [ ] **Step 4: Commit**

```bash
git add src/app/api/dvr/recording-status/route.ts src/stores/recording-store.ts
git commit -m "fix(dvr): auto-clear isRecording when FFmpeg recording finishes (A1)"
```

---

### Task 2: Unify recording indicator sources across channel list and video player (A2)

**Files:**
- Modify: `src/app/player/video-player.tsx`
- Modify: `src/app/player/recording-control.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `recordingChannelIds` from store (already populated by polling), `selectedChannel` from page state
- Produces: Video player badge and Stop button now reflect recording state from either `isRecording` (store flag) OR `recordingChannelIds` (authoritative FFmpeg process map)

- [ ] **Step 1: Update video-player.tsx to check both signals**

Using `Edit` tool on `src/app/player/video-player.tsx`, find the line `const isRecording = useRecordingStore((state) => state.isRecording);` and after it add:

```typescript
const recordingChannelIds = useRecordingStore((state) => state.recordingChannelIds);
const showingRecording = isRecording || recordingChannelIds.includes(selectedChannel?.id || '');
```

Then replace the recording badge block (lines 423-428) with:

```tsx
{/* Recording Status */}
{showingRecording ? (
  <Badge variant="destructive" className="flex items-center gap-1 h-8 text-xs">
    <Circle className="h-2 w-2 animate-pulse" />
    Recording
  </Badge>
) : (
  <Button
    variant="ghost"
    size="sm"
    className="h-8 px-2 bg-black/50 text-white/70 border-white/20 hover:bg-white/20 hover:text-white text-xs gap-1"
    onClick={() => {
      if (selectedChannel) {
        handleRecordChannel(selectedChannel.id, selectedChannel.name, selectedChannel.url);
      }
    }}
    title="Record this channel"
  >
    <Circle className="h-3 w-3" />
    Record
  </Button>
)}
```

Then replace the Stop button condition on line 446 (`{isRecording && (`) with `{showingRecording && (`.

- [ ] **Step 2: Update recording-control.tsx to accept an optional `channelId` prop**

Using `Edit` tool on `src/app/player/recording-control.tsx`, replace the entire `RecordingControl` component (lines 84-101) with:

```tsx
interface RecordingControlProps {
  channelId?: string;
}

function RecordingControl({ channelId }: RecordingControlProps) {
  const isRecording = useRecordingStore((state) => state.isRecording);
  const recordingChannelIds = useRecordingStore((state) => state.recordingChannelIds);
  const isActive = isRecording || (channelId ? recordingChannelIds.includes(channelId) : false);

  if (isActive) {
    return (
      <Badge variant="destructive" className="flex items-center gap-1">
        <Circle className="h-2 w-2 animate-pulse" />
        Recording
      </Badge>
    );
  }

  return (
    <span className="text-muted-foreground text-xs">No recording</span>
  );
}
```

- [ ] **Step 3: Pass `channelId` prop to `RecordingControl` in page.tsx**

Using `Edit` tool on `src/app/page.tsx`, find `<RecordingControl />` and replace with:

```tsx
<RecordingControl channelId={selectedChannel?.id} />
```

- [ ] **Step 4: Commit**

```bash
git add src/app/player/video-player.tsx src/app/player/recording-control.tsx src/app/page.tsx
git commit -m "fix(dvr): unify recording indicators across channel list and video player (A2)"
```

---

### Task 3: Reduce recording start delay from 60s to 10s (A3)

**Files:**
- Modify: `src/lib/recorder/worker.ts:453`

- [ ] **Step 1: Reduce the check interval from 60s to 10s**

Using `Edit` tool on `src/lib/recorder/worker.ts`, line 453, replace:

```typescript
recorderInterval = setInterval(checkSchedules, 60_000);
```

with:

```typescript
recorderInterval = setInterval(checkSchedules, 10_000);
```

- [ ] **Step 2: Verify the change works**

Start the dev server and confirm the worker logs show `checkSchedules` running every 10 seconds. Schedule a recording and confirm FFmpeg starts within 10 seconds.

- [ ] **Step 3: Commit**

```bash
git add src/lib/recorder/worker.ts
git commit -m "fix(dvr): reduce schedule check interval from 60s to 10s (A3)"
```

---

### Task 4: Write Phase B task briefs (tasks 47–57)

**Files:**
- Create: `.superpowers/sdd/recordings-implement/tasks-briefs.md`

- [ ] **Step 1: Write task briefs**

Write each task as a one-line entry with title and description:

```
## Phase B Task Briefs — Recording Feature Enhancements

### Task 47 — Recording Timeout
Auto-stop FFmpeg if it runs past the schedule end time. In `worker.ts`'s `checkSchedules()`, find active schedules where `end <= now` with a running process and send SIGINT.

### Task 48 — Recording Start Notification
Show a toast when a scheduled recording begins. The polling endpoint should return a `recentlyStarted` field that the client consumes to trigger a toast.

### Task 49 — Recorded Media with Playback
List completed recordings on the DVR page with video playback. Add `GET /api/dvr/recordings` endpoint with status filtering, and add a playback tab to the DVR page.

### Task 50 — Concurrent Recording Limit Indicator
Show a UI badge when the max concurrent recording limit is reached. Read `maxConcurrentRecordings` from `SystemConfig`, expose via the recording-status endpoint, show count in the video player toolbar.

### Task 51 — Record Similar / Series Recording from Channel List
Allow recording all future episodes of a show from the channel list or video player, using the existing `recordSeries` API flow (`POST /api/dvr/schedule` with `recordSeries: true`).

### Task 52 — Recording Status Persistence
Add `recordingScheduleIds` to the Zustand persist middleware whitelist so recording state survives page refreshes.

### Task 53 — Recording Cleanup on Schedule Cancel
When a pending schedule is cancelled via `cancelRecording()`, also delete any partial recording files that may have been created before the schedule transitioned to `active`.

### Task 54 — EPG Integration for Recording
Pass EPG program metadata (`programId`, `category`, `description`) when creating a recording schedule from the EPG guide rather than just channel info.

### Task 55 — Recording Quality Config
Allow per-channel or global recording quality settings. Store `recordingQuality` in `SystemConfig`, read from the status endpoint, and pass to FFmpeg via `-crf` flag.

### Task 56 — Recording Storage Management
UI for viewing recording file sizes and storage usage on the DVR page. Add a storage stats endpoint and display total/used storage with per-recording size.

### Task 57 — Scheduled Recording Notifications
Notify the user when a series recording captures a new episode and the recording is complete. Integrate with the notification system or use toast to announce new episodes.
```

- [ ] **Step 2: Commit task briefs**

```bash
git add .superpowers/sdd/recordings-implement/tasks-briefs.md
git commit -m "docs: add Phase B task briefs for recordings-implement (tasks 47-57)"
```

---

## Self-Review

1. **Spec coverage**: A1 (auto-clear) → Task 1, A2 (unify indicators) → Task 2, A3 (reduce delay) → Task 3, Phase B definitions → Task 4. All covered.
2. **Placeholder scan**: No TBD, TODO, or vague steps. All code is concrete and executable.
3. **Type consistency**: `recordingScheduleIds` (Task 1) is derived from `activeProcesses.keys()`. `recordingChannelIds` is from the existing worker export. `showingRecording` is consistent across Task 2 steps. No type mismatches.
4. **Task independence**: Task 3 (A3) is independent of Tasks 1 and 2. Task 4 (briefs) is independent. Task 2 depends on Task 1's `recordingScheduleIds` being in the endpoint, but `recordingChannelIds` was already there. Task 2's core change (`showingRecording`) only needs `recordingChannelIds` which was already in the endpoint.
