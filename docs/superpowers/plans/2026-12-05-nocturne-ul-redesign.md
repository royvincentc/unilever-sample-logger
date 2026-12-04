# UL Sample Logger: "Nocturne" redesign in blue and violet (plan)

Status: **draft for approval, no code written yet.** Branch `redesign/nocturne-ul` (worktree `..\UL-nocturne`, cut from `origin/main` 33cbd06). Nothing merges or pushes to `main` without the user's yes. Before any merge, back up `main` as a branch and tag `backup/main-pre-nocturne-<date>`.

Reference: IPI `origin/master` 378ebe8 (`DESIGN.md`, `src/styles/*`, `src/shell/*`, `src/scene/*`, `MotionGlyph.tsx`). Borrow the system; UL keeps its own routes, data and functions.

## 1. How UL differs from IPI (what does not port directly)

| Area | IPI | UL today | Consequence |
|---|---|---|---|
| Styling | ~10 legacy stylesheets, class-based | Tailwind utilities in TSX that read CSS vars (`text-[var(--text-primary)]` ×160, `border-[var(--border-subtle)]` ×111, …), 227 hard scale classes (`primary-*`, `surface-*`, `slate-*`…), only ~950 lines of CSS (`index.css`, `style.css`, `design/precision-lab.css`, `design/collaboration.css`) | Repainting the existing var names and the `@theme` scales recolours most of the app on day one. Wrapping CSS in `layer(legacy)` matters less; the 227 hard classes are swept per route. |
| Theme | Dark only | Light / dark / system (`useTheme`, toggle on Dashboard + Settings; e2e clicks "Use dark theme") | **Decision needed** (see §7). Recommend dark only, like IPI. |
| Motion | CSS + router `viewTransition` | framer-motion in 38 files (`layoutId` nav indicators, `RouteTransition`, `MotionConfig`) | Keep framer-motion (no new dep); retune springs to Nocturne timings. Add the glyphs and scene as plain React/CSS/WebGL. |
| Product brief | n/a | `PRODUCT.md` says no blur, no decorative loops, low-end devices first | The user's new request overrides this. Mitigate: WebGL only on login (+ optional home hero), poster on `isConstrainedDevice`/reduced motion, no `backdrop-filter` on constrained devices. Update `PRODUCT.md` + write `DESIGN.md` in Phase F. |
| Third-party UI | Excalidraw | Excalidraw (whiteboard), react-big-calendar, dnd-kit kanban | Each needs a scoped override sheet. |
| Fonts | Geist, Geist Mono, Unbounded | Inter | Add `@fontsource-variable/{geist,geist-mono,unbounded}` (3 deps, same as IPI). |

## 2. Blue/violet token table ("Nocturne Indigo")

Three brand inks; all semantic colours derive from them.

| Token | Value | Role | Contrast (computed, WCAG) |
|---|---|---|---|
| `--brand-abyss` → `--bg-app` | `#070a1c` | deep navy base | n/a |
| `--surface-1` | `#0f1430` | panels | n/a |
| `--surface-2` | `#171d43` | raised / inputs | n/a |
| `--surface-3` | `#212858` | hover / selected | n/a |
| `--brand-violet` → `--accent` | `#9b6bff` | primary accent, focus ring, active nav | 5.56 on bg, 4.59 on s2, 3.94 on s3 (UI ≥3 ✓; as text only on bg/s1/s2) |
| `--accent-hover` | `#b291ff` | hover, accent text on s3 | 7.84 bg / 5.56 s3 ✓ |
| `--accent-soft` | `#1d1840` | tinted selected fill | n/a |
| `--brand-ice` → `--ice` | `#6ef2ff` | highlight, data, "New sample" CTA fill, sync pulse | 14.78 bg ✓ |
| `--accent-ink` | `#070a1c` | ink on violet/ice fills | 5.56 on violet, 14.78 on ice ✓ (white on violet is only 3.53, so don't use it) |
| `--text-1` | `#eef0ff` | body | 17.3 bg / 12.3 s3 ✓ |
| `--text-2` | `#b4b9dc` | secondary | 10.2 bg / 7.2 s3 ✓ |
| `--text-3` | `#8c92bd` | muted | 6.5 bg / 4.61 s3 ✓ |
| `--line` | `rgba(238,240,255,.13)` | hairlines (decorative) | n/a |
| `--line-strong` | `rgba(238,240,255,.40)` | control boundaries | ≈3.4 on bg ✓ (.28 was 2.55 ✗) |
| `--success` | `#6FD3B0` | kept | 10.9 bg ✓ |
| `--warning` | `#F2B84B` | kept | 11.0 bg ✓ |
| `--critical` | `#FF6B5A` | kept; warm red, can't be mistaken for violet | 7.0 bg ✓ |
| `--info` | `#8DB8E0` | kept | 9.4 bg ✓ |

Rules: ice is a highlight, never a status. `--info` (steel blue) sits near ice, so info badges always carry an icon and text. Status never relies on colour alone. The legacy names `--bg-card`, `--bg-input`, `--bg-hover`, `--bg-selected`, `--text-primary|secondary|muted`, `--border-color|subtle` and the Tailwind `@theme` scales `primary-*`, `accent-*`, `surface-*` are re-pointed at these tokens in Phase A, so the existing markup picks them up. Chart and category colours (ENVI / WATER / AIR / RM-FG-SFG): violet `#9b6bff`, ice `#6ef2ff`, periwinkle `#7c93ff`, orchid `#e08bff`, each with a text label.

## 3. Nav hierarchy (built from `App.tsx` routes)

**Rail (desktop ≥1024), grouped by task:**
- **Log**: Home `/` · New sample `/new` (ice CTA) · Offline queue `/queue` (pending badge)
- **Lab**: Incubations `/incubation` · Calendar `/calendar` · History `/history`
- **Records**: Live sheet `/live` · Logbook `/logbook` · Reports `/results`
- **Team**: Shared boards `/kanban/:id?` · Whiteboard `/whiteboard/:id?`
- **Footer**: Settings `/settings` · Sign out · workspace badge
- Brand mark: a crisp violet→ice sphere with an inset shade and no wide glow (IPI pitfall).

**Top bar:** route title + motion glyph · online/offline + queue sync status · Sync records · Shift summary · notifications · personnel sync. The actions already exist in `Header.tsx`; they're restyled, not rebuilt.

**Mobile dock (<1024):** Home · History · **New sample** (raised ice button) · Queue (badge) · Menu (opens the rail as the existing `dialog` "Workspace navigation"). It's the same items as today's `BottomNav`, so tests keep working.

## 4. Motion scene and glyphs (recoloured)

- **Login scene**: port `BlobField` (WebGL grainy blob) + `PixelField` fallback. Shader constants: `OBS→ABYSS vec3(0.027,0.039,0.110)`, `NEON→VIOLET vec3(0.608,0.420,1.000)`, `SUN→ICE vec3(0.431,0.949,1.000)`, plus an indigo mid-shade `vec3(0.180,0.140,0.470)` for the body. Violet core, ice rim light, grain on navy. Re-record `public/media/blob-{loop.webm,mp4,poster.jpg}` with `scripts/record-blob-loop.mjs`. Fallback order: WebGL → video → poster. Reduced motion or a constrained device gets the poster immediately. The PIN / password / Google sign-in controls and their names stay the same.
- **Route glyphs** (small SVG loops beside the title; they stop under reduced motion or when the tab is hidden, via the existing `useMotionActivity`): Home: colony bloom on a plate · New sample: pipette drop · Queue: two-arrow sync orbit · History: clock sweep · Incubations: plate breathing in a warm ring · Calendar: day tick · Live sheet: row scan · Logbook: page turn · Reports: document lines writing · Boards: cards shuffle · Whiteboard: pen stroke · Settings: gear quarter-turn.
- **Home hero**: keep the spotlight + plate parallax and "Today's reminders". Repaint the spotlight violet with an ice rim.

## 5. Phases and review gates

Each phase ends with a gate: 1440 and 390 screenshots sent to the user, plus `tsc`, `npm test` and the relevant e2e spec. The next phase starts only after the user approves. Sonnet executes from this plan; Opus reviews at each gate.

| Phase | Scope | Files (indicative) | Gate checks |
|---|---|---|---|
| **A. Foundation** | Layer order `@layer legacy, tokens, base, components, shell, routes` (Tailwind's own layers stay as they are); tokens.css from §2; repoint legacy vars and `@theme` scales; Geist/Unbounded fonts; dark only (if approved) with `theme-init` + `theme-color` meta; base reset + focus ring | `src/styles/{index,tokens,base}.css`, `src/index.css`, `index.html`, `useTheme.ts` | Whole app reads navy/violet; contrast script (`tools/design-preview/contrast.cjs`) passes |
| **B. Shell** | Rail, top bar and mobile dock per §3, extending `Sidebar/Header/BottomNav/Layout` (no new components where these extend cleanly) | `src/components/Layout/*`, `src/styles/shell.css` | `dashboard-shell.spec.ts` green; no horizontal overflow at 390/768/1440 |
| **C. Controls** | Buttons, inputs, `CustomSelect/ComboBox/DatePicker/TimePicker/MultiSelect`, radio, tables, `Pagination`, `StatusBadge`, dialogs (`ShiftSummaryModal`, `PatchNotesModal`, `ReportIssueModal`), toast, `OfflineBanner` | `src/components/ui/*`, `src/styles/controls.css` | Keyboard pass through one form; focus is visible everywhere |
| **D. Motion** | Login scene (§4), route glyphs, framer springs retuned to Nocturne timings (press 100 / fast 160 / base 240 / enter 340ms), Settings motion on/off switch | `src/scene/*`, `MotionGlyph.tsx`, `design/motion.ts`, `LoginPage.tsx`, `RouteTransition.tsx` | WebGL-null → video → poster checked; reduced motion settles at once; constrained device gets the poster |
| **E. Pages** | Route by route in `src/styles/routes/*.css` + sweep the 227 hard palette classes: E1 Home + New sample (4 forms) + Queue · E2 History + Live sheet + Logbook + Reports · E3 Incubations + Calendar (react-big-calendar skin) · E4 Kanban + Whiteboard (Excalidraw dark skin) + Settings editors | `src/pages/*`, `src/components/{forms,kanban,whiteboard,settings,collaboration,dashboard}/*` | All 4 e2e specs + unit tests; screenshot every route at both widths |
| **F. Legacy purge** | Delete `style.css`, `precision-lab.css` and the old light tokens one sheet at a time with a screenshot diff after each; carry over only rules that live markup still matches; remove leftover `dark:` variants; write `DESIGN.md`; update `PRODUCT.md` brand commitments; `ScienceGraphic` palette | `src/*.css`, `src/design/*`, docs | Full suite, build, final review pack → user sign-off → (only on yes) backup + merge |

## 6. Global constraints (tests and behaviour that must survive)

- Data, routes, API endpoints, IndexedDB queue/storage version, auth (PIN, password, Google), Sheets mapping, DOCX export and the Telegram summary are not touched. This is presentation only.
- Accessible names the e2e specs use stay exactly the same: "Collapse sidebar", "Expand sidebar", "Menu", dialog "Workspace navigation", `/pending sync/`, "Sync records", "Shift summary" + its dialog/date picker/Telegram buttons, "Sign in with Google", "Use another Google account", kanban/whiteboard buttons (Fullscreen, Fit drawing, PNG, SVG, Export .excalidraw, Rename, Delete note, Undo delete, Move …, Settings for …), "Simulate offline/online", headings "Laboratory priorities", "Image recovery". `id="workspace-sidebar"` stays. "Use dark theme" goes away if dark only is approved; that spec gets updated in Phase A.
- Keep the class hooks tests or code query (`lab-sidebar`, `lab-nav-link`, `lab-bottom-nav`); restyle, don't rename.
- Low-end devices: one mounted page per route, no blur on constrained devices, glyph loops pause when hidden.

## 7. Decisions for the user (before Phase A)

1. **Dark only?** Recommended (Nocturne is dark by design; it removes the light-theme upkeep and the toggle). The alternative keeps a light variant, which roughly doubles Phase A/C token work.
2. **WebGL scene on the Home hero too, or login only?** Recommended: login only. Home keeps the existing spotlight/parallax, recoloured, because of low-end lab devices.
3. **Accent values**: violet `#9b6bff` + ice `#6ef2ff` as proposed, or shift (e.g. a bluer violet `#7c6bff`)?

## Not covered / risks

- The main UL checkout is 1 commit behind `origin/main` and has untracked files (`CLAUDE.md` etc.). The trial branch is cut from `origin/main`, so that local state stays untouched.
- `tools/design-preview` (synthetic fixture server) is the screenshot source for gates; I haven't checked yet that it still runs on Vite 8.
