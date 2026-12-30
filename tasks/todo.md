# Task List: Fix Live Playback Stall Recovery

Source plan: `tasks/plan.md`

## Task 1: Implement buffer-stall recovery in the HLS ERROR handler

**Description:** The `'hlsBufferStalled'` listener in `useHlsPlayer` is dead code — HLS.js
never emits that event. The real `bufferStalledError` arrives through `Hls.Events.ERROR`
and is currently swallowed, so a stalled stream freezes forever. Replace the dead handler
with real recovery: when `data.details === 'bufferStalledError'`, snap the video back to
`hls.liveSyncPosition`, show a "reconnecting" message, and call `hls.startLoad()` to
resume. Delete the fake-event block entirely.

**Acceptance criteria:**
- [x] The `hls.on('hlsBufferStalled' as any, ...)` block is removed from `use-hls-player.ts`
- [x] The `ERROR` handler branches on `data.details === 'bufferStalledError'` before the fatal/destroy path
- [x] On stall: `video.currentTime` is set to `hls.liveSyncPosition` (when finite) and `hls.startLoad()` is called
- [x] On stall: a reconnecting message is surfaced via `onPlaybackMessage`
- [x] Existing failover-to-alternatives and 4xx/404/dead-source behavior is unchanged
- [x] No `hlsBufferStalled` string literal remains anywhere in `src/`

**Verification:**
- [x] `grep -rn 'hlsBufferStalled' src/` returns nothing (exit 1 = no matches)
- [ ] `npx tsc --noEmit` passes — **blocked by pre-existing errors unrelated to this task** (see note below)
- [x] `npm run lint` reports no new errors in `src/hooks/use-hls-player.ts` (eslint exit 0)
- [ ] Manual: play a live channel, induce a stall, confirm snap-back + reconnect message

> **Note on tsc:** The project has pre-existing type errors at HEAD (e.g. `SUBTITLE_TRACKS_FOUND` not in the installed hls.js `Events` enum — present at HEAD line 212, not introduced here — plus errors in `admin-dashboard/`, `e2e/`, `src/lib/epg/daemon.ts`, `src/lib/recorder/worker.ts`, `src/app/player/video-player.tsx`). My change introduces **zero** new errors; the only error in `use-hls-player.ts` is the pre-existing `SUBTITLE_TRACKS_FOUND` one.

**Dependencies:** None

**Files likely touched:**
- `src/hooks/use-hls-player.ts`

**Estimated scope:** S (1 file)

---

## Task 2: Prevent `handleGoLive`'s `MANIFEST_PARSED` auto-play listener from accumulating

**Description:** The fallback path in `handleGoLive` (`page.tsx:661-668`) calls
`hls.once(Hls.Events.MANIFEST_PARSED, () => video.play())` every time it reloads the
source. Repeated "LIVE" clicks accumulate `.once` listeners on the same HLS instance;
later ones never fire and persist until the instance is destroyed. Make the listener
idempotent so repeated calls don't pile up.

**Acceptance criteria:**
- [x] Repeated `handleGoLive` calls do not add duplicate `MANIFEST_PARSED` listeners
- [x] Auto-play still fires exactly once when the reloaded manifest parses
- [x] No unhandled listener state leaks across channel switches

**Verification:**
- [ ] `npx tsc --noEmit` passes — **blocked by pre-existing errors unrelated to this task** (see Task 1 note; `src/app/page.tsx` itself is clean)
- [x] `npm run lint` reports no new errors in `src/app/page.tsx` (eslint exit 0)
- [ ] Manual: click "LIVE" rapidly several times on a stalled stream; confirm it plays and doesn't fire multiple play() calls

**Implementation note:** A `goLiveManifestHandlerRef` ref tracks the registered handler. Before each registration, the previous handler is removed via `hls.off(Hls.Events.MANIFEST_PARSED, prevHandler)` — verified against the installed hls.js that `once` stores the original `fn` and `off`/`removeListener` matches by reference, so this reliably dedupes. Channel switch is handled automatically: the old HLS instance is destroyed on reload, so a stale ref is a harmless no-op `off` on the new instance.

**Dependencies:** None (independent of Task 1; can run in parallel)

**Files likely touched:**
- `src/app/page.tsx`

**Estimated scope:** XS (1 file)

---

## Task 3: Surface playlist load failures to the user

**Description:** `fetchPlaylist`'s `catch` only `console.error`s and `finally` sets
`loading = false`, but there is no error state and no user feedback — a failed playlist
load leaves the user staring at a spinner (or a silently empty channel list). Add an
error state and a toast so the failure is visible and recoverable (refresh button
already exists via the header).

**Acceptance criteria:**
- [x] `fetchPlaylist` failure sets an error state (not just logs)
- [x] A toast is shown on playlist load failure
- [x] The error state renders a visible message instead of an empty/spinner UI
- [x] Existing success path (channel selection, restore-last-played) is unchanged

**Verification:**
- [x] `npx tsc --noEmit` — no new errors introduced (total project errors unchanged at 28, all pre-existing; `src/app/page.tsx` clean; the one `channel-list.tsx` error is the pre-existing "Add to My List" `Plus` icon onClick/title type issue at line 384, untouched by this task)
- [x] `npm run lint` reports no new errors in `src/app/page.tsx` and `src/app/player/channel-list.tsx` (eslint exit 0)
- [ ] Manual: block `/api/iptv/channels` (e.g. browser dev-tools) and confirm a toast + error message appear instead of a hanging spinner

**Implementation note:** Added `playlistError` state in `page.tsx`; `fetchPlaylist` now resets it to `null` at start and sets it (plus a destructive toast) in `catch`, with `finally` clearing `loading` as before. The success path is untouched - only the `catch` branch and the `setPlaylistError(null)` reset at the top were added. `playlistError` is threaded into `ChannelList`, which renders an error card (red "Couldn't load channels" message + Retry button calling `onFetchPlaylist`) between the skeleton spinner and the channel list in the "all" tab. Recovery already existed via the header Refresh button (wired to `fetchPlaylist`); the in-tab Retry button is a second path. Note: `channel-list.tsx` had pre-existing uncommitted changes in the working tree (episodes props, `<button>` to `<div>`); this task layered only the `RefreshCw` import, `playlistError` prop/destructure, and the error block on top.

**Dependencies:** None (independent of Tasks 1–2; can run in parallel)

**Files likely touched:**
- `src/app/page.tsx`
- `src/app/player/channel-list.tsx`

---

## Checkpoint: After Tasks 1–3

- [ ] Type-check passes: `npx tsc --noEmit`
- [ ] Lint passes: `npm run lint` (no new errors)
- [ ] No `hlsBufferStalled` string literal remains anywhere in `src/`
- [ ] Build succeeds: `npm run build`
- [ ] Manual: play a live channel, let it stall, confirm it snaps back to live with a "reconnecting" message instead of freezing
- [ ] Review with human before considering playback work complete