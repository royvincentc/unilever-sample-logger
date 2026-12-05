# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

QC microbiology laboratory staff logging samples and coordinating shared laboratory work. Repository README identifies a Unilever laboratory in the Philippines.

## Product Purpose

Preserve mobile/offline sample logging while adding shared Kanban notes and drawings. The approved feature plan requires collaborative editing, viewer access, recoverable deletion and Drive checkpoints.

## Capabilities and Constraints

Existing React/Vite SPA on Vercel. Collaboration uses verified Firebase Google identities and explicit server-managed memberships; approved defaults specify a single QC workspace with admin/editor/viewer roles. Provisioned identities, credentials and Drive destination remain open operational inputs. No automatic Drive sharing changes.

## Brand Commitments

In 2026-12 the user approved the "Nocturne Indigo" redesign, which replaces the earlier Precision Lab and neutral blue looks. It mirrors the IPI QC workspace's Nocturne system and is recoloured to deep navy (#070a1c), violet (#9b6bff) and ice (#6ef2ff). The app is dark only. The status colours (success, warning, critical, info) are kept, and status and category colour always come with text or an icon.

The rail, top bar and mobile dock follow the app's own routes. Each route has a small motion glyph, and the login has a WebGL grainy-blob scene with video and poster fallbacks. Motion respects the Settings "Interface motion" switch and the system reduced-motion setting, and constrained devices get the poster and no blur.

The home tab keeps "Today's reminders" and the hero spotlight with plate parallax. The redesign is presentation only and leaves data, routes and submission logic untouched. The full system is described in DESIGN.md.

## Evidence on Hand

README.md, DESIGN.md, design/README.md (Precision Lab history), existing components and the approved IMPLEMENTATION_PLAN.md. No verified new live-service behavior yet.

## Accessibility & Inclusion

Keyboard movement, readable note colors, mobile column navigation, reduced motion and fullscreen focus restoration are required. Viewers can read/export and pan/zoom drawings.
