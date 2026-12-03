# Changelog

All notable changes to EmbedBay are documented in this file.
Release notes for each tagged build are automatically extracted from the matching version section below and included in both the GitHub Release and the in-app updater feed (`latest.json`).

## v0.1.5

### What's New
- **Opt-In Pre-release Updates Channel & Terms & Conditions:** Added a **Try Pre-release Versions** toggle in **Settings → About → Software Updates** gated behind an explicit **Pre-release Program Terms & Conditions** dialog. Opting in dynamically resolves the highest signed SemVer release (including `-beta` and `-rc` builds) from `HeronKyaw/emvect` with full Ed25519 signature verification, displays a **Pre-release** badge in the update banner and About panel, and persists your channel preference and T&C acceptance across upgrades.
- **Channel-Aware Background Tray Updates:** Minimized-to-tray background update checks now respect your selected Stable or Pre-release update channel.

### Bug Fixes
- **Nested Dialog Close Isolation:** Stopped nested `<dialog>` close/cancel events from bubbling to outer modal dialogs such as Settings.

## v0.1.4

### What's New
- **Collection-Scoped Mode Switcher & Interactive Breadcrumbs:** Replaced the floating collection tab bar with an integrated `Records | Search | 2D/3D` mode switcher and interactive breadcrumb segments (`Connections / <Connection> ▾ / <Collection> ▾`) for fast connection and collection switching.
- **Whole-Page Explorer & Search Scrolling:** Updated Vector Explorer, Search Playground, and `RecordTable` to scroll naturally as a single page so search controls, score telemetry, and results are no longer trapped inside a cramped table viewport.
- **Resizable & Toggleable Sidebar (`Ctrl+B`):** Added drag-to-resize (`160px–300px`, double-click to reset, persisted across sessions), a `Ctrl+B` (`⌘B`) keyboard shortcut, a titlebar toggle button, and a Command Palette entry.
- **Top-Bar Downloads & Background Activity Center:** Moved engine/app downloads and background workspace jobs (document chunking/ingestion, imports/exports, engine uninstalls, backups, restores, and migrations) into two dedicated, fixed-width top-bar icon buttons with pinned center search alignment.
- **Record Deletion Confirmation:** Added explicit destructive confirmation dialogs before deleting single records, bulk-selected records, or records inside the Record Inspector.

### Bug Fixes
- **Background Document Ingestion & Auto-Refresh:** Minimizing or clicking outside the Import/Export dialog while chunking/embedding now preserves live progress in the top bar without duplicating the background toast, and automatically refreshes collection records and counts upon completion.
- **Global Engine Uninstall Tracking:** Tracked engine uninstalls in global store state so closing the uninstall dialog no longer leaves **Uninstall** or **Create Instance** clickable or causes Windows `Access is denied` errors on retry.
- **In-Collection Delete Cleanup:** Deleting a collection while viewing it now closes all tabs (`Records`, `Search`, `2D/3D`) for that collection and returns immediately to the Collections overview.
- **Engine Store Card Alignment:** Fixed adjacent Engine Store cards stretching vertically when a neighboring card expands to show download progress.

## v0.1.3

### What's New
- **In-App Update Module:** Added an offline-first update check during the splash screen, a slim top workspace **Update Banner** with **What's New** / **Update Now** actions, indicator dots on **Settings** and **About**, and a **Command Palette (`Ctrl+K`)** update action.
- **Background Download & Restart Prompt:** Updates now download in the background (tracked in the bottom **Status Bar** Downloads popover) and prompt with **Install & Restart Now** or **Later** once finished.
- **Formatted Live Release Notes:** Fetches the live GitHub Release description and renders formatted Markdown (**What's New / Bug Fixes**) cleanly inside **Settings → About**, stripping web-only installer boilerplate.
- **Clickable Windows Tray Notifications:** When running in the background (`--minimized`), EmbedBay sends a native Windows toast notification once per new release; clicking it opens EmbedBay directly to **Settings → About**.

### Bug Fixes
- **Post-Update Relaunch:** Reopens the full EmbedBay window automatically after installing an update instead of staying minimized in the system tray.
- **Safe Database Shutdown on Update:** Gracefully stops running local vector database services before applying an in-app update.

## v0.1.2

### Bug Fixes
- **Launch on OS Startup (Windows):** Fixed an issue where EmbedBay failed to start minimized in the system tray after a reboot when Windows Explorer's taskbar was not yet ready. Tray initialization now retries in the background and falls back to opening the main window if the tray remains unavailable.
- **Autostart Path Refresh:** Re-registers the autostart entry on launch when enabled so it always points to the current executable with `--minimized` after upgrades or moves.

## v0.1.1

### What's New
- Added Engine Detail product views, downloadable engine progress tracking with pause/resume/stop, and Migrations page.
- Added full-page animated onboarding flow and engine last-used grace period.
- Fixed clearing instance group to Ungrouped and live-editing running instance metadata.
