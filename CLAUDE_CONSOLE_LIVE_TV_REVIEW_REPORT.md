# Claude Console Review Report: Live TV System

Date: May 8, 2026

## Purpose

This report is intended as a handoff for Claude Console to review the current **Live TV / IPTV system** in this repository and suggest improvements. The goal is not only to review code quality, but also to evaluate:

- stream reliability
- browser playback behavior
- data integrity for watch/favorite/reliability tracking
- source aggregation and failover correctness
- security and auth consistency
- maintainability of the current architecture

## Product Summary

The main user-facing application is a **Next.js live TV player** that:

- fetches IPTV channel playlists from multiple external sources
- deduplicates matching channels across sources
- plays streams in-browser using `hls.js`
- tracks favorites, watch history, trending, and channel reliability
- offers limited source failover when alternatives exist

There is also a separate **free content discovery catalog** for movies/anime/web series/TV series, but that is a parallel system and is **not the focus of this review**.

## Core Live TV Entry Points

- Main live TV UI: `src/app/page.tsx`
- Channel API: `src/app/api/iptv/channels/route.ts`
- EPG API: `src/app/api/iptv/epg/route.ts`
- Reliability API: `src/app/api/reliability/route.ts`
- Feedback API: `src/app/api/feedback/route.ts`
- Favorites API: `src/app/api/favorites/route.ts`
- History API: `src/app/api/history/route.ts`
- Source aggregation: `src/lib/iptv-sources/index.ts`
- Source deduplication: `src/lib/iptv-sources/deduplicator.ts`
- Reliability scoring utility: `src/lib/reliability.ts`
- Validation schemas: `src/lib/validations.ts`
- Data models: `prisma/schema.prisma`

## Current Architecture

### 1. Source ingestion

The system currently pulls channels from external playlist-based sources:

- `iptv-org`
- `free-tv`
- `legal-plus`
- legacy/internal support still exists for `world-iptv`

Relevant files:

- `src/lib/iptv-sources/iptv-org.ts`
- `src/lib/iptv-sources/free-tv.ts`
- `src/lib/iptv-sources/index.ts`
- `src/lib/iptv-sources/types.ts`

Current behavior:

- each source adapter fetches remote M3U content
- source playlists are parsed into `ExtendedChannel` objects
- the aggregator combines source playlists
- deduplication creates a primary channel and may attach `alternatives`

Important note:

- `world-iptv` is no longer active in the main product surface, but **legacy type support and dedup priority logic still mention it**

### 2. Channel aggregation and failover

`src/lib/iptv-sources/deduplicator.ts` builds signatures using:

- `name + country`
- `name + category`
- `tvg-id`
- `name only`

The deduplicator chooses a primary channel based on source priority and stores remaining matches in `alternatives`.

Potential risk areas:

- false-positive deduplication due to loose `name only` matching
- inaccurate alternative grouping when metadata quality is poor
- source priority comments are outdated and still mention `world-iptv`

### 3. Browser playback

The live player is implemented in `src/app/page.tsx` using `hls.js` where possible.

Key playback behavior:

- HLS streams are loaded into a `video` element
- the player applies optional quality and low-latency settings
- fatal HLS network errors now attempt bounded retry before failover
- failover uses `selectedChannel.alternatives`
- the app tracks the currently active stream attempt so reporting and UI can reflect the actual source being played

Important current capabilities:

- `activeStreamAttempt` is used for reporting and current-source display
- playback success analytics are now triggered from the first confirmed play event
- automatic broken reporting uses the active attempt instead of always blaming the primary source

### 4. Reliability and analytics

The system persists these channel-level metrics in `ChannelStats`:

- `viewCount`
- `favoriteCount`
- `brokenCount`
- `lastWatched`
- `lastBrokenReport`
- `reliabilityScore`

Scoring logic is in `src/lib/reliability.ts`:

- base score starts at 100
- broken reports reduce score
- views and favorites provide capped bonuses

The main routes involved are:

- `src/app/api/reliability/route.ts`
- `src/app/api/feedback/route.ts`
- `src/app/api/history/route.ts`
- `src/app/api/favorites/route.ts`

## Reliability Work Already Implemented

The following issues were already addressed recently:

- fatal HLS network errors no longer loop forever without failover
- the player now retries a bounded number of times before escalating to source failover
- “show broken” client/server filtering behavior was corrected
- broken reports are now attributed to the active stream attempt
- automatic reliability decay now recalculates on repeated broken reports
- history/view counting moved to first successful playback event rather than effect entry
- `world-iptv` was removed from the active runtime product surface and from the “all sources” aggregation path

## Strengths of the Current System

- clear separation between source ingestion and UI playback
- Prisma-backed persistence for favorites/history/feedback/stats
- `hls.js` recovery logic is present and more robust than before
- failover support exists, even if still simple
- the system already enriches playlist results with reliability data from the database
- user-facing reliability concepts are present and useful

## Known Gaps and Risks

These are the main issues I believe Claude should review carefully.

### 1. Public IPTV source reliability remains the fundamental weakness

Even with player fixes, the app still depends on public playlists and third-party stream URLs. Many failures are likely caused by:

- dead upstream links
- geo-blocking
- CORS restrictions
- required headers or cookies
- browser incompatibility vs VLC/native apps
- token expiration or DRM constraints

This is not fully solvable at the player level alone.

### 2. Favorites data integrity appears weak

In `src/app/api/favorites/route.ts`:

- adding a favorite always increments `favoriteCount` in `ChannelStats`
- this can happen even when the favorite already exists and the `Favorite` upsert only updated an existing row
- deleting a favorite does not decrement `favoriteCount`

This means `favoriteCount` can drift upward and stop representing reality.

### 3. Reliability and feedback logic is duplicated across routes

Both of these routes contain reliability update logic:

- `src/app/api/reliability/route.ts`
- `src/app/api/feedback/route.ts`

Although both now use the shared scoring function, the mutation logic is still split across routes. Claude should review whether this should be centralized into a service or helper layer to avoid future drift.

### 4. Automatic reliability reporting uses a dummy feedback user

In `src/app/api/reliability/route.ts`, automatic broken reports create a `ChannelFeedback` row with:

- `userId: 'demo-user'`

This introduces a data-consistency and auth-model mismatch compared with the authenticated feedback route. Claude should review whether:

- automatic reports should be stored separately
- anonymous/system feedback needs a dedicated actor model
- or the schema should support nullable/system-origin feedback cleanly

### 5. Threshold logic is inconsistent

There is a mismatch between:

- `isReliable` in `src/app/api/reliability/route.ts` using `reliabilityScore > 60`
- channel filtering in `src/app/api/iptv/channels/route.ts` using `reliabilityScore > 50`

Claude should review whether there should be a single shared threshold policy.

### 6. The main live TV page is very large and doing too much

`src/app/page.tsx` currently combines:

- source selection
- channel filtering
- HLS player setup
- failover logic
- keyboard shortcuts
- watch tracking
- reliability UI
- feedback dialog
- favorites/history/trending UI
- EPG rendering

This file is now a major maintenance risk. Claude should suggest a decomposition strategy, likely splitting into:

- player hook/service
- source/filter hook
- channel list panel
- playback panel
- analytics/reliability hook
- feedback module

### 7. Deduplication heuristics may be too loose

The current deduplication strategy in `src/lib/iptv-sources/deduplicator.ts` uses a `name only` fallback signature. That may merge distinct channels that share a common name.

Claude should assess:

- how likely false merges are
- whether alternative grouping should be stricter
- whether channel URLs or normalized metadata should influence grouping

### 8. Legacy source drift still exists

Even though `world-iptv` was removed from the active product surface:

- type definitions still include it
- validation schema still accepts it
- source status and source naming still include it
- deduplicator priority comments still reference it

Claude should review whether to fully retire it from the codebase or keep it only for backward compatibility with existing DB rows.

### 9. Browser playback limitations are not abstracted from source health

A stream can be “alive” but still fail in the browser due to:

- CORS
- mixed content
- missing DRM support
- unsupported codecs
- bad manifests

The current system treats many of these as general playback failure. Claude should review whether the app needs:

- clearer error classification
- browser capability checks
- source compatibility flags
- proxying or server-assisted validation for some cases

### 10. No real stream health pipeline exists yet

The system currently learns mostly from user playback failures and manual reports. It does not appear to have:

- scheduled health checks
- manifest probing
- precomputed source status
- circuit-breaking for repeatedly failing URLs

Claude should suggest whether the app should adopt a background health model rather than relying only on end-user failure feedback.

## Additional Observations

- Source adapters use Next.js fetch revalidation, which is good, but real-world upstream instability may still make API requests noisy.
- History intentionally allows duplicates, but Claude should confirm whether that aligns with product expectations.
- The reliability score formula is simple and understandable, but it may be too naive for production use.
- The system currently mixes “licensed/official” and “public playlist” style sources in the same live-TV UX, which may deserve clearer labeling.
- The new free-content discovery catalog exists in `src/app/discover/page.tsx`, but it is out of scope unless Claude sees opportunities to share abstractions cleanly without coupling it back into IPTV logic.

## Suggested Review Tasks for Claude Console

Please review the live TV system and respond with:

1. A prioritized list of architecture problems, bugs, or design risks.
2. Any incorrect assumptions in the current failover, deduplication, or reliability model.
3. Suggestions for improving stream health detection and source quality scoring.
4. Suggestions for improving browser playback resilience for HLS streams.
5. Suggestions for cleaning up the main page architecture.
6. Any data-integrity issues in favorites/history/feedback/stats.
7. Any auth, abuse, or security concerns in current API routes.
8. A practical refactor plan that can be implemented incrementally.

## Specific Questions for Claude

1. Should channel deduplication continue to use flexible signatures, or should it move to a more conservative model to reduce false merges?
2. Should reliability updates be moved into a single shared service layer rather than being split between feedback and reliability APIs?
3. Should favorites/history/reliability all derive stats from source-of-truth tables instead of incrementing counters directly?
4. Should we add scheduled health checks and a cache of manifest validity outside the request path?
5. Should alternative-source failover be expanded beyond current `alternatives` into a richer retry matrix?
6. Should the app distinguish between:
   - dead source
   - browser-incompatible source
   - geo-blocked source
   - auth-gated source
   - DRM-protected source
7. What is the cleanest way to break up `src/app/page.tsx` without destabilizing the current UX?

## Recommended Files to Inspect First

- `src/app/page.tsx`
- `src/app/api/iptv/channels/route.ts`
- `src/app/api/reliability/route.ts`
- `src/app/api/feedback/route.ts`
- `src/app/api/favorites/route.ts`
- `src/app/api/history/route.ts`
- `src/lib/iptv-sources/index.ts`
- `src/lib/iptv-sources/deduplicator.ts`
- `src/lib/reliability.ts`
- `src/lib/validations.ts`
- `prisma/schema.prisma`

## Reviewer Context

This codebase has already had one pass of live-stream reliability fixes, but it still needs a deeper review for:

- structural correctness
- long-term maintainability
- telemetry correctness
- source quality strategy
- production readiness

If useful, Claude can treat this as a **technical design review plus bug-risk audit**, not just a style/code cleanup pass.
