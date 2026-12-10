# Plan: smooth motion on low-end PCs + micro-animations

No new dependencies (framer-motion@12 already installed). CSS transform/opacity/stroke-dashoffset only.

## Root causes (Part A)
1. `src/motion.ts:4-10` `isConstrainedDevice()` true for hardwareConcurrency<=4 or deviceMemory<=4; `src/scene/BlobField.tsx:67` forces `'poster'` for them -> most office PCs get a still image, never WebGL or video.
2. `BlobField.tsx:134-151` draws every rAF (60/120/144 Hz), no fps cap, no frame-time adaptation; heavy fragment shader saturates integrated GPUs -> whole UI stutters.
3. `blob.frag.glsl.ts:171` renders two scenes during each 12 s crossfade -> periodic hitch.
4. Loop/video run while scrolled off-screen (only tab visibility checked).
5. Synchronous shader compile/link + LINK_STATUS check blocks main thread on mount (ANGLE/D3D).
6. `src/styles/scene.css:23-30` grain `mix-blend-mode: overlay` over playing video; `preload="auto"` ignores Data Saver.
7. `src/hooks/useMotionActivity.ts` uses framer `useReducedMotion()` only, ignoring the app's "Interface motion" setting.
8. `src/styles/routes/team.css:351` `backdrop-filter: blur(4px)`.

## Workstream 1: performance (owns: src/motion.ts, src/scene/BlobField.tsx, src/scene/quality.ts (new), src/styles/scene.css, src/hooks/useMotionActivity.ts, src/styles/routes/team.css, tests/scene-quality.test.ts (new), package.json test script)
- `quality.ts`: `QUALITY = [{scale:.75,dprCap:1.5,fps:60},{scale:.5,dprCap:1.25,fps:30},{scale:.35,dprCap:1,fps:30}]`; `nextQuality(level, avgFrameMs): number|'video'` — slow when avgFrameMs > 1.5*(1000/fps); steps down only.
- `motion.ts`: `isConstrainedDevice()` now picks the starting level (1 vs 0), not the poster. Update doc comment.
- `BlobField.tsx`: `still = !record && !motion.animate`; resize uses quality ref (`min(DPR,dprCap)*scale`, record mode scale 1); non-blocking compile via `KHR_parallel_shader_compile` polled per rAF (sync fallback; cancel on cleanup); IntersectionObserver `inView` gates loop and video play/pause; fps cap in tick (time advances by real delta, skip draw when `now-lastDraw < 1000/fps - 2`); ~2 s window watchdog -> `nextQuality` -> resize or `setBase(fallback)`; fresh window whenever loop restarts; `fallback = navigator.connection?.saveData ? 'poster' : 'video'` used for context loss / compile fail / watchdog exhaustion; `data-quality` attribute. Record mode (`?scene=record`) skips watchdog/cap/observer.
- `scene.css`: `.blob-field` background = `var(--bg-app) url('/media/blob-poster.webp') center/cover`; grain `::after` only for `[data-mode="poster"]`.
- `useMotionActivity.ts`: use `useWorkspaceMotion()` `{animate, visible}`; return shape unchanged.
- `team.css:351`: `backdrop-filter: none`.
- Tests: `tests/scene-quality.test.ts` (fast keeps, slow steps down, last -> 'video', 33 ms @30fps keeps); add to `test` script.

## Workstream 2: micro-animations (owns: src/components/ui/StatusGlyph.tsx (new), src/styles/glyph.css, src/components/ui/Button.tsx, src/components/auth/LoginPage.tsx, src/pages/SampleHistory.tsx, src/pages/SubmissionQueue.tsx, src/components/whiteboard/ExcalidrawEditor.tsx, src/components/settings/DriveDestination.tsx, src/components/collaboration/ResourceEditor.tsx, src/pages/Dashboard.tsx (one line))
- `StatusGlyph({state:'busy'|'download'|'done', className='w-4 h-4'})`: inline 24-unit SVG, aria-hidden, focusable=false, data-state, currentColor, MotionGlyph stroke style. busy = faint ring + rotating 90° arc (always spins; global reduced-motion rule freezes it). download = static tray + arrow drifting down 2.5px and fading, loop. done = circle + check drawn once (pathLength=1). `is-live` class from `useWorkspaceMotion().animate` (pattern of MotionGlyph.tsx:81); download/done animate only under is-live.
- `glyph.css`: `.status-glyph` stroke styles; `.sg-track{opacity:.25}`; busy arc reuses `mg-spin .8s linear infinite` with transform-box view-box origin 12px 12px; `@keyframes sg-drop`; check reuses `mg-write` once; reduced-motion block: `.status-glyph.is-live *{animation:none!important}`.
- Button.tsx: Loader2 -> `<StatusGlyph state="busy"/>` (same 16px box).
- LoginPage.tsx:~581 Google sign-in div spinner -> `<StatusGlyph state="busy" className="w-5 h-5 text-[var(--accent)]"/>`.
- SampleHistory.tsx:~293 Report download: while downloading show download glyph + "Preparing…" + aria-busy.
- SubmissionQueue.tsx:~100: sending -> busy, success -> done (w-5 h-5).
- ExcalidrawEditor.tsx:~40 `exporting` state for png/svg, disable buttons, download glyph on the clicked one, clear in finally.
- DriveDestination.tsx: validate button busy glyph + aria-busy; checkpoint download `fetching` state -> download glyph + disabled, clear in finally.
- ResourceEditor.tsx Save to Drive: `saving` state, try/finally, disabled, busy glyph replaces Save icon.
- Dashboard.tsx:~159 empty state `<ScienceGraphic kind="empty" animated />`.

## Do not animate
List rows, skeletons, metric numbers, form fields/validation, card hovers, offline banner/dot loops, extra toast effects, existing RefreshCw spins, anything looping while no work happens. No confetti, success overlays, error shakes or lingering "done" on buttons.
