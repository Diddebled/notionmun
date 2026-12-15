# NotionMUN Modifications

Original code: Motion, Copyright (c) 2026 Paul Taechaaukarakul.
Original project: https://github.com/Paul2556/Motion
License: Common Public Attribution License 1.0, reproduced in LICENSE.

## 2026-10-29

- Integrated the supplied Motion source with the original local committee app.
- Added persistent browser storage and migration of the original saved data.
- Added workspace backup/restore, CSV/TSV imports and CSV report export.
- Added a resolution editor, presentation view, print and text export.
- Replaced the app shell with NotionMUN branding, navigation and dashboard.
- Added committee-scoped chair's notes, included in backups.
- Retained Motion attribution, license notices and archived license material.
- Removed automatic external analytics and made cloud services optional.
- Added responsive layouts and regression/browser tests.

## 2026-10-30

- Refreshed 249 country/territory flag assets from a pinned Flagpack revision,
  preserved its full MIT notice, and added public flag credits and file hashes.
- Documented the five inherited historical illustrations separately under CPAL-1.0.
- Added verified CC BY 4.0 reference-venue photographs, visible attribution,
  original-source links and modification records, separate from software licensing.
- Standardized the public name to NotionMUN without changing saved data formats.
- Added Vercel production build configuration and SPA deep-link routing.
- Added an automatically generated, sanitized source archive available from
  the license page under CPAL-1.0. Archive contents exclude credentials,
  environment files, browser session data, runtime logs and dependencies.

## 2026-11-04

- Updated the shared tagline to "From Motion To Notion" and added the exact
  user-supplied quote with its author and displayed date to the dashboard.

## 2026-11-09

- Updated the displayed website name, navigation branding and page metadata to
  NotionMUN.com.
- Added GitHub Pages deployment with repository-relative assets, reloadable hash
  navigation, and session links that retain their private login fragments.

## 2026-11-11

- Audited the newly supplied Motion archive against the integrated workspace.
- Added manual conference/roster editing, committee presets, agenda/calendar,
  a bulletin board, a local conference directory and registration statuses.
- Added roll-call ballots with attendance quorum, abstention checks, resolved
  passes, saved vote rosters and linked resolution outcomes.
- Added resolution autosave, amendments, revision history and Markdown export.
- Added workspace libraries, recovery snapshots, preference backup, offline
  application caching, install/update controls and a same-device presenter.
- Added conference-wide reporting, attendance history, activity exports,
  local feedback, sharing tools, diagnostics and command search.
- Improved optional cloud attendance, day-tagged records, account isolation,
  broadcast stopping/deletion and server access checks. Original infrastructure,
  owner emails, email notifications and telemetry remain disconnected.
- Added regression coverage and documented implemented/configuration-dependent
  behavior in FEATURES.md. Preserved source and artwork attribution.

Except for the user-supplied quotation displayed as provided, these modifications
do not imply endorsement by the original developer. The quotation has not been
independently verified.

## 2026-12-12

- Updated the dashboard quote to "I love NotionMUN" with the attribution "Paul T."
  while keeping the displayed date 11/4/2026. Copyright notices are unchanged.

## 2026-12-13

- Added roll call search, status filters, absence totals and bulk actions
  scoped to matching delegates. Preserved observer voting restrictions.
- Added ordered batch selection of unqueued delegations that have not spoken,
  speaker code search, and multi-step undo and redo for attendance and the
  speaker queue, including recorded speaking times.
- Kept import and restore confirmations visible across committee changes.

## 2026-12-13: Interface transitions

- Added brief page, dialog, navigation and control feedback, with local cues
  for attendance totals, speaker changes and queue positions. New effects
  respect both the in-app and operating system reduced-motion settings.

## 2026-12-13: Motion tuning

- Made page, dialog and speaker transitions more visible. Added a short
  dashboard sequence and stronger pointer feedback while preserving reduced
  motion and keeping the timer independent.

## 2026-12-13: Speaker queue and page switching

- Animated keyed speaker rows across reordering, advancing and undo without
  delaying timer changes. Reduced-motion preferences skip the movement.
- Warmed commonly used chair screens during idle time and other tools on
  navigation intent. Local chair screens no longer need the cloud SDK.

## 2026-12-15

- Added an independent caucus clock, remaining speech capacity, queue overrun
  warnings and a second countdown on the room display.
- Restored paused speech time and actual speaking duration on return to the floor
  and when undoing an advance. Added a final 15-second visual cue.
- Connected the floor to the committee notebook with timestamped speaker labels.
  Notes stay off the presenter view and live broadcast.
