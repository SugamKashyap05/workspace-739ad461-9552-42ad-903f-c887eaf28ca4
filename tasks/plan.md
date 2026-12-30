# Implementation Plan: Fix Live Playback Stall Recovery

## Overview

Two playback complaints — channels showing **old footage instead of live**, and a channel
**stuck on a frozen frame** — share one root cause identified in the diagnostic audit: the
buffer-stall recovery path in `src/hooks/use-hls-player.ts` is **dead code**. It registers
a handler for the string `'hlsBufferStalled'`, which HLS.js never emits (the real event
is `Hls.Events.BUFFER_STALLED_ERROR`, delivered through the `ERROR` handler). The actual
`bufferStalledError` is then silently swallowed, so a stalled stream never snaps back to
the live edge and the video freezes indefinitely.

This plan fixes the recovery path and two related error-handling gaps surfaced by the
audit. All changes are confined to the frontend playback layer — **no schema, API, or
database changes**.

## Architecture Decisions

- **Recover inside the existing `ERROR` handler**, not a new event listener. HLS.js
  delivers `bufferStalledError` through `Hls.Events.ERROR`; that is the single source of
  truth for HLS errors, so recovery belongs there. This eliminates the fake-event
  handler entirely.
- **Recovery = snap to live + resume loading**, not destroy/failover. A stall is
  transient; the stream is still valid. Only after repeated stalls should the existing
  failover-to-alternatives logic kick in (it already runs via `handlePlaybackError`).
- **Keep the existing failover behavior intact.** The `bufferStalledError` branch is
  inserted before the fatal/destroy path so 4xx/404/dead-source classification and
  alternative failover are unaffected.
- **Surface failures to the user.** The audit found two places where errors are
  `console.error`'d and then silently dropped: the stall itself (no "reconnecting"
  message) and `fetchPlaylist` (loading spinner forever). Both get user-visible feedback.

## Task List

### Phase 1: Core recovery fix

- [ ] Task 1: Implement buffer-stall recovery in the HLS ERROR handler; remove the dead `'hlsBufferStalled'` listener

### Phase 2: Related error-handling gaps

- [ ] Task 2: Prevent `handleGoLive`'s `MANIFEST_PARSED` auto-play listener from accumulating
- [ ] Task 3: Surface playlist load failures to the user (toast + error state)

### Checkpoint: After Tasks 1–3

- [ ] Type-check passes: `npx tsc --noEmit`
- [ ] Lint passes: `npm run lint` (no new errors)
- [ ] No `hlsBufferStalled` string literal remains anywhere in `src/`
- [ ] Build succeeds: `npm run build`
- [ ] Manual: play a live channel, let it stall (throttle network / switch tabs), confirm it snaps back to live with a "reconnecting" message instead of freezing

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Stall recovery could cause rapid snap-back loops if the stream is genuinely dead (not just stalled) | Medium — annoying jumpiness, or infinite recovery loop | Cap recovery: only snap to live when `hls.liveSyncPosition` is finite and the offset is sane; the existing `maxNetworkRecoveryAttempts` counter and failover already bound how many times we retry before destroying the stream |
| `isLive` state is only recomputed on `LEVEL_LOADED`, so it can lag behind reality | Low — UI-only (DVR timeline / LIVE badge), does not affect playback | Not fixed in this plan; tracked as a follow-up. Do not "fix" it speculatively without a reproduction |
| `npm run build` may be slow or fail for unrelated reasons in this large app | Low — blocks the checkpoint | If build fails for unrelated reasons, fall back to `npx tsc --noEmit` + `npm run lint` as the gate for these frontend-only changes |

## Open Questions

- **Which channel shows old footage?** If its m3u8 URL is a catchup/VOD URL (e.g.
  `/catchup/` or `timeshift`), that is a *data* issue in the playlist, not a code issue —
  the player would correctly play the VOD feed. Confirming the channel name would
  rule this in or out before we invest in the code fix.
- **Does the stall reproduce reliably?** If it only happens on specific channels or
  networks, we may need to add logging (a `SystemLog` entry on stall) to confirm the
  fix worked in production.