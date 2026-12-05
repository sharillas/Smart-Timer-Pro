# Changelog

## [4.1.1] - 2026-12-05

The Companion buttons no longer draw their icon and text over the coloured border.

### Fixes
- Companion presets: the icon, the label and the clock digits now stay inside the border, so a long label such as "START A+B" or "SEMAFORO ON" no longer touches it; long labels shrink to fit the button

### Changes
- README: new previews of the Companion presets (state borders, messages with a destination, External Sync, Agenda and status indicators), drawn from the module's own presets with `scripts/render-companion-previews.js`

## [4.1.0] - 2026-12-05

The Companion module is rebuilt for Bitfocus Companion 5.0 and covers everything that changed in v4.

### New Features
- **Companion module for Companion 5.0 or later** (module API 2.x): the module no longer loads in Companion 4
- **Buttons with coloured borders**: every preset keeps its icon and gains a border — blue for Timer A, violet for Timer B, teal for External Sync — that turns green while the timer runs, yellow in warning, orange in danger, red when expired and grey when the timer is switched off; the same on the Stream Deck and the web emulator
- **Presets for both timers**: Timer A (Main), Timer B (Second) and A + B sections with start, pause, reset, quick times, +/- minute, display modes and the HH / MM / SS displays; Timer A also has Agenda mode, Bar and Semaforo and Undo
- **Messages with a destination**: show/hide on A, B or A+B, quick messages 1-5 that show their text and destination on the button and turn blue while on screen, and a "Show on" option in the Trigger Instant Message action
- **Timer option on the actions**: Start, Pause, Toggle, Reset, Add/Subtract, Set Display Mode, Toggle and Hide Message act on the Main Timer, the Second Timer or both
- **State feedbacks**: timer running, warning, danger, expired and switched off per timer, and "a message is on screen" per timer and per quick message slot
- **Undo action** and a **Second Timer** and **message destination** set of variables (`t2_*`, `main_state`, `msg_main`, `msg_t2`, `msg_N_target`)
- **`GET /api/companion`** also returns the Second Timer, the timer names, which timers are switched on, each timer's message and the destination of each quick message; every field of v4.0.0 is still there

### Changes
- Buttons saved with the previous module are upgraded on load: they act on the Main Timer (the old Hide Message button keeps hiding both timers)
- The module is packaged with the official Companion builder; the release asset keeps its name

### Fixes
- A change of port or PIN in the connection now applies at once (the previous module kept the first values until Companion restarted)
- A wrong PIN is shown as "Authentication failure" instead of being ignored
- A request that never answers (the PC asleep, a cable pulled) no longer freezes the clock and borders: every request times out after 1.5 seconds and the connection turns red
- "Both" no longer starts, pauses or resets a timer that is switched off in the app
- A quick message slot that is empty no longer sends a request

## [4.0.0] - 2026-12-05

A redesign of the operator window and a complete second timer. Every timer is now a self-contained unit with its own controls, screen elements, outputs and settings. The API commands and the Companion module from v3 keep working: a command without a target still acts on the Main Timer.

### New Features
- **New operator window**: warm graphite design with bundled fonts (Inter for the interface, JetBrains Mono for the times), one strip per timer (Main, Second, External Sync) on the left and the settings fixed on the right; narrow-window layout included
- **Complete Second Timer**: its own background, logo, messages, loading bar, semáforo, clock, font and colours, and its own Logo mode, drawn on the output by the same code as the Main Timer
- **Timer names**: the Main and Second Timer can be named in the settings; the names show in the operator window only (strips, message destinations, presets), never on the outputs or in the API
- **On/off switch per timer**: a switched-off timer disappears from the operator window; a timer that is running or has an output open cannot be switched off (APPLY warns and keeps it on)
- **Messages with a destination**: each quick message is saved with its destination (Main Timer, Second Timer or both) and the "Send to" selector shows live status per timer
- **One logo per timer**: the Main and Second Timer each have their own logo, served as an image with a version number instead of being re-sent on every update
- **Outputs per timer**: every strip has an Output row — **Display** (full screen on an external monitor, the primary display is never used), **Window** (resizable window for when there is no external monitor) and **Web Timer** (the timer page in the browser, link copyable); the page learns about monitors being plugged or unplugged
- **Live Monitor selector**: preview the Main or the Second Timer live
- **New v4 icon (Contagem)**: per-size artwork — full icon from 48 px, simplified at 32 px, ring only at 24 and 16 px — for the app, installer, tray (per-scale files) and header
- **Apply and Discard**: nothing in the settings changes live until APPLY; only the fields you changed are sent, DISCARD drops them, and audio uploads and External Sync fields wait for APPLY too
- **External Sync in the settings**: Resolume, Pixera, WATCHOUT and OSC are configured in their own settings section; TEST CONNECTION uses the values you have typed but not applied yet; Pixera has its own host; the OSC listener rebinds when the port changes

### Changes
- **PIN protects by default**: every endpoint needs the PIN unless it is on the read-only allowlist, and a test checks that no route is left out
- **Settings validated on the server**: values out of range are refused or clamped; profiles and presets are clamped to the valid range
- **Output settings**: transparent background is available for the Main and Second Timer (applied when the output is opened)
- **Second Timer bar** is centred by default (X 50)

### Fixes
- Setting X or Y to 0 no longer falls back to the default
- The PIN can be removed by clearing the box and saving
- APPLY no longer sends every field, so a setting changed from another station is not reset silently
- The untranslated `sync_guide_btn` label in the External Sync card
- Profile import no longer brings in a switched-off timer that is busy; hiding a message with no target hides it on every timer
- FOLLOW works with a PIN set; the Pixera IP kept in `syncHost` by a v3.0.1 settings file is migrated only when Pixera was the source
- Tests read source files with LF line endings so they pass on Windows checkouts

### Known limitations
- Second Timer labels in the settings are English only
- The main timer default bar position (X 10) draws the bar partly off-screen on the left; adjust it in Position & Size
- A logo that is refused on upload gives no message to the operator, and logos have no size limit
- macOS builds and Companion actions for the Second Timer are not part of this release

## [3.0.1] - 2026-10-03

### Fixes
- **External Sync window**: closing it with the X now closes it for good (no auto-reopen); the OPEN DISPLAY button toggles between OPEN DISPLAY and CLOSE DISPLAY (same for the Second Timer button)
- **HH:MM:SS:MS display**: the external sync timer (presenter window, GUI card and Companion) now shows exactly HH:MM:SS:MS — 2-digit hours, minutes, seconds and 2-digit hundredths of a second, with sub-second precision kept server-side

## [3.0.0] - 2026-10-03

### New Features
- **New v3 logo everywhere**: vector icon (SVG source) applied to the app window, tray, in-app header (white variant), favicons (16/32), Windows installer/uninstaller/exe/shortcuts and the new macOS icon (`icon.icns`) — rendered with supersampling, boosted strokes at small ICO sizes
- **Second Timer**: fully independent second timer (countdown / count-up / time of day) running simultaneously with the main timer on its own display output or window; configurable text format, colors, background, position and size in a dedicated settings group
- **Always-open Settings column**: permanent right-side column with collapsible accordion groups (only one open at a time) and an APPLY button at the end — changes take effect on apply; the Settings button was removed
- **Resizable columns**: drag the two subtle dividers to resize the interface columns (persisted between sessions), content reflows automatically
- **Graphite skin**: clean professional dark graphite theme as the app default (color theme picker removed; the app always uses the default theme)
- **Web Timer window**: the remote page now opens in a dedicated resizable window (440×860, minimizable/maximizable)
- **macOS support**: Intel (x64) + Apple Silicon (arm64) DMG/ZIP builds via GitHub Actions, hardened runtime, `icon.icns` generated from the SVG

### Changes
- **REMOTE button renamed to WEB TIMER**
- **Buttons restyled**: GO renamed to START (bigger, stands out), PAUSE/RESET are text-only white, RESET is red, second timer and sync START buttons renamed
- **Preset badges**: auto-formatted labels — "01 Min", "10 Min", "02 H", "45 Seg" (always derived from the seconds)
- **Bigger app title** in the header
- Removed the Color Theme setting (uses the default theme everywhere)

### Fixes
- Settings accordion toggling rewritten (one group open at a time, no stuck states)
- Settings selects no longer overflow the column width
- The settings column divider now works on maximized/ultra-wide windows (removed a media query that was pinning the settings width)
- Fixed a crash when changing language/font/background (references to a removed save function)

## [2.1.3] - 2026-09-30

### Fixes
- **Sync settings not saved**: the IP/port/timeline fields of the External Sync Timer card were saving the wrong settings object — editing them now persists immediately
- **Sync window not moving**: OPEN DISPLAY now reopens the window on the newly selected monitor, and the fallback window mode has a real frame (draggable) and remembers its last position/size
- **Updates only on demand**: removed the automatic update check at launch — the app only checks when CHECK FOR UPDATES is pressed

### New Features
- **TEST CONNECTION button** in the External Sync Timer card: verifies the link to the configured provider (Resolume web server, Pixera TCP API, HTTP URL or the OSC listener) and shows the exact result/error

## [2.1.2] - 2026-09-29

### Changes
- **In-app header icon**: now a white version of the clock icon (white outline + white rounded square border, transparent background) so it stands out on the dark app background
- **Sharper shortcuts/exe icon**: the ICO now includes 96px/128px entries and thicker strokes at 16/24/32/48px so the icon keeps its definition in Explorer, Start Menu and desktop shortcuts

## [2.1.1] - 2026-09-29

### Changes
- **New icon everywhere** (vector source `assets/icon.svg`): app window, tray, in-app header, installer, uninstaller, exe and shortcuts now use the new clock icon (dark blue #00077F, transparent background)
- Added `npm run icon` to regenerate `icon.png`, `icon.ico` and the in-app header logo from the SVG (Chromium rasterizer + PNG-in-ICO packer, no new dependencies)

## [2.1.0] - 2026-09-29

### New Features
- **Pixera (TCP API) provider**: the app polls Pixera directly over its native JSON-RPC 2.0 TCP API (no scripts needed on the Pixera side) and shows the countdown to the next "countdown relevant" cue. Supports both framings — `JSON/TCP(dl)` (0xPX delimiter) and `JSON/TCP` (pxr1 + size header)
- **Pixera guide rewritten**: verified step-by-step setup (Settings → API → JSON/TCP(dl) + port), with a PowerShell test snippet

## [2.0.0] - 2026-09-29

### New Features
- **External Sync Timer**: a second timer that follows the remaining time of a cue running in **Resolume Arena 7** (REST), **Pixera R25** or **WATCHOUT 7** (HTTP / OSC), displayed on its own screen in a dedicated black window with timecode font
- **Sync card**: full control in the main panel — provider picker (none / Resolume / Pixera-Watchout HTTP / OSC), per-provider fields, FOLLOW ON/OFF (continuous) and SYNC NOW (grab once), NO SIGNAL badge on connection loss, display picker with OPEN DISPLAY
- **Second presenter window**: the sync timer opens on the chosen monitor (never the primary) with fallback window and auto-recovery
- **Companion module**: External Sync actions (Start, Pause, Reset, Follow On/Off, Sync Now), variables (`sync_time`, `sync_hours`, `sync_minutes`, `sync_seconds`, `sync_ms`, `sync_source`, `sync_connected`) and HH : MM : SS : MS display presets
- **Setup guide**: per-server tutorial (Resolume / Pixera / WATCHOUT) with Lua script for Pixera — in-app (GUIDE button on the sync card) and in `docs/SYNC_GUIDE.md`

### Changes
- Main timer clock (SHOW CLOCK) position is now configurable (`clockX` / `clockY` percentages)

## [1.9.0] - 2026-09-15

### New Features
- **Visual presets**: 4 slots to save and apply the current look (background, fonts, colors, timer size)
- **Configurable flash**: when the countdown keeps running past zero, the display flashes 3x, 6x or 8x (or infinitely) and then stays solid red — configurable in Settings. Added a manual **FLASH ON/OFF** button in Controls for live events (flashes until turned off)
- **Settings drawer**: settings now slide in from the right as a drawer instead of a centered popup
- **Ultra-wide layout**: when the window is maximized on wide screens, the interface uses the full width

### Removed
- **Prestart mode**: removed entirely (mode, card, caption and settings) — superseded by Agenda/Logo
- Companion module: Prestart preset removed

### Fixes
- **Installer/shortcut icon**: the packaged exe was never getting the app icon (a build config flag inherited from the base project disabled resource editing, and the rcedit step fails on this machine). A new afterPack hook patches the icon directly — the exe and installer now carry the correct icon

## [1.8.3] - 2026-09-15

### Bug Fixes
- **Primary display is never used for the timer output** when external displays exist: the primary is excluded from the display pickers and from the fallback logic (selecting the primary left the operator stuck behind the fullscreen presenter)
- **Escape closes the presenter window**: safety net so the external display can always be dismissed from the keyboard

## [1.8.2] - 2026-09-15

### New Features
- **External display selection**: choose which monitor receives the presenter when multiple displays are connected. Available in two places: a quick "▾" dropdown next to the EXTERNAL DISPLAY button (header) and a dropdown in Settings > Display. The choice is saved and used on the next open; falls back to the primary display if the chosen monitor is disconnected

## [1.8.1] - 2026-09-15

### Removed
- **Progress ring**: removed entirely (setting, rendering and docs) — it overlapped the layout and did not fit the project vision

## [1.8.0] - 2026-09-15

### New Features
- **Show Clock**: toggle in Controls — displays the current time (top-right) on the external display in countdown/count-up modes, in the GUI preview and on the remote page
- **Prestart card**: dedicated card in the main panel with caption presets (STARTS IN, COMEÇA EM, OPENING SOON, custom), live preview and a button to start the mode (moved out of Settings)
- **Preset badges**: time presets redesigned as outline badges with large text ("10 MIN", "2 H", "45 SEG") in the current language; the active preset is highlighted; editing and persistence unchanged
- **Color themes**: quick color palettes in Settings (Default, Cyan, Magenta, Lime, Monochrome)
- **Message fade**: messages now fade in/out smoothly on the external display (layout stays stable)
- **Agenda progress on remote**: the remote page shows a progress bar of the current session
- **Auto-open external display**: option in Settings to open the presenter window when the app starts
- **Tutorial**: in-app tutorial button in Settings (EN/PT) + Quick Start in the Companion module help

### Removed
- "Minutes... / SET TIME" input (redundant with the preset badges and custom HH:MM:SS)
- Dead code: "both" indicator state and the unused message flag

## [1.7.5] - 2026-09-15

### Bug Fixes
- **Agenda stop blocked the timer**: after starting and stopping the rundown, the display stayed in agenda mode with no active session, so the main timer transport stopped working. Stopping the agenda (or reaching the last session) now returns the display to countdown mode
- **Time of Day frozen in the live monitor**: the GUI preview clock only updated when a state event arrived. It now ticks every second in Time of Day mode (like the presenter)

## [1.7.4] - 2026-09-15

### Changes
- **New app icon everywhere**: clock logo (dark blue rounded square at 50% opacity + original clock artwork) applied to the window title bar, in-app header, system tray, installer and desktop/Start Menu shortcuts

## [1.7.3] - 2026-09-15

### Bug Fixes
- **Prestart frozen timer**: switching to Prestart while the countdown was running stopped the tick (the display froze). Prestart now counts down like countdown (stop-at-zero included) and switching back continues normally
- **Ring overlap in Prestart**: the progress ring was centered on the whole stack, crossing the timer text when a caption was visible. The ring now wraps the timer text itself and renders behind it

## [1.7.2] - 2026-09-15

### Improvements
- **Presenter layout reworked**: caption, timer and message are now stacked vertically (no more message overlapping the timer). Sizes clamp by viewport height, so the layout fits short windows (e.g. the 800x300 fallback window) and low-resolution external monitors
- **Modern embedded fonts**: Orbitron, Anton, Bebas Neue and Montserrat ship with the app (work offline on any machine). New "Caption / Message Font" setting and new options in the timer font dropdown
- Prestart caption and agenda session name now use the caption font (Anton by default)

## [1.7.1] - 2026-09-14

### New Features
- **Update from the GUI**: Settings > Updates shows the current version, a "CHECK FOR UPDATES" button and live status (checking, downloading, ready, up-to-date). The automatic check at launch remains active.

### Bug Fixes
- **Close button (X)**: now closes both the main window and the external display (previously the presenter stayed on the external monitor). The app remains in the system tray.
- **Companion module**: HELP page now displays correctly (`companion/HELP.md` placement) and the agenda display preset no longer uses duplicate element ids (which broke the preset list).

## [1.7.0] - 2026-09-14

### New Features
- **Session log**: Records start/pause/reset, mode changes, agenda sessions and messages; export CSV from Settings
- **Agenda in Companion**: Start/Next/Stop actions, session + time display preset, and agenda variables (name, time left, total)
- **Prestart mode**: "STARTS IN" caption with countdown for pre-event screens
- **Progress ring**: Optional visual ring around the timer showing remaining time (Settings > Prestart & Ring)
- **OSC output**: Sends /stp/start, /stp/pause, /stp/warning, /stp/danger, /stp/end, /stp/reset to a configurable host/port (lighting consoles etc.)
- **Webhooks**: POSTs JSON events (start, warning, end, ...) to a configurable URL
- **Remote control page**: Lightweight mobile-first page at `/remote.html` (button "REMOTE" in the header)
- **Multi-language**: English/Português toggle (Settings > Language)
- **Undo**: Ctrl+Z reverts the last reset/add/mode/agenda action
- **Agenda timeline**: Visual progress bar of sessions in the Agenda card
- **HTTPS (optional)**: Self-signed certificate generated automatically; requires app restart
- **CI/CD**: GitHub Actions runs the test suite on every push and builds + publishes releases automatically on tags

### Changes
- Companion module updated to v1.7.0

## [1.6.0] - 2026-09-14

### New Features
- **Optional access PIN**: Configurable in Settings > Security. When set, control commands require the PIN; displays and monitoring stay open. The Companion module has a matching PIN field. The PIN never leaves the server (not in broadcasts, API responses or profile exports)
- **Automated test suite**: `npm test` runs 12 tests covering the timer engine, agenda, messages, audio, profiles, CSRF and PIN protection (development only, never touches user data)

### Changes
- Companion module updated to v1.6.0 (PIN support)

## [1.5.0] - 2026-09-14

### New Features
- **Agenda / Rundown mode**: Session list with per-session countdown, auto-advance, and session name on the external display
- **Event Profiles**: Export/import the full event setup (settings, messages, presets, agenda, logo) as a JSON file
- **Danger audio**: Third audio slot played when entering the danger zone (falls back to the warning sound)
- **Auto-update**: The app now checks for updates via GitHub releases and offers one-click restart to install
- **OBS integration guide**: New `docs/OBS.md` with browser source + transparent overlay setup
- **Configurable hotkeys**: GO/Pause, Reset and Message shortcuts can be reassigned in Settings

### Improvements
- **Drift-free timer**: Countdown/count-up now run against the wall clock (`Date.now()`), eliminating drift over long events
- **Presenter auto-recovery**: The external display window reopens automatically if it crashes or the monitor is unplugged
- **Reconnect banner**: Both windows show a visible "connection lost" banner and recover automatically
- Presenter window updates in place (no full DOM rebuild every second)

## [1.4.2] - 2026-09-13

### New Features
- **Keyboard shortcuts**: Space = GO/PAUSE, R = RESET, M = toggle message (main window)
- **System tray**: Closing the window now minimizes to the tray with quick controls (GO/Pause, Reset, Quit) — the timer keeps running in background
- **Mobile/tablet ready**: Responsive layout for small screens (remote control from phone/tablet on the same network)
- **CSRF protection**: Foreign browser origins are rejected on API requests

### Improvements
- Presenter window now updates in place (no more full DOM rebuild every second) — smoother on external monitors
- `bump-version.js` now supports `patch`, `minor` and `major` bump types

### Bug Fixes
- Removed dead code (unused alert flags)

## [1.4.1] - 2026-09-13

### Bug Fixes
- **Logo lost on restart**: The uploaded logo is now correctly restored after restarting the app
- **LAN access**: Server now binds to `0.0.0.0` (all interfaces) so Companion and other devices on the network can connect; previously it was loopback-only
- **Single instance**: Second launch now focuses the existing window instead of crashing with a port conflict
- **Port conflict**: Friendly error dialog when port 3000 is already in use

### Docs
- Companion docs: corrected folder paths (`companion/smart-timer-pro`) and variable names

## [1.4.0] - 2026-09-10

### New Features
- **Editable default presets**: Default quick presets (00:00, 1m, 5m, ...) can now be edited (HH:MM:SS)
- **Independent indicator buttons**: Separate Loading Bar and Semáforo ON/OFF buttons (mutually exclusive)
- **Font dropdown**: Choose font type from a dropdown in Settings
- **Transparent overlay window**: Transparent, borderless, always-on-top window to overlay presenter apps (PowerPoint)
- **New theme**: Gray/blue color scheme with white titles (+2px)
- **Modern STM icon**: Gray/blue icon with "STM" letters

### Changes
- GO and RESET button text increased by 4px
- Companion module updated to v1.4.0

## [1.3.0] - 2026-09-10

### New Features
- **Status Indicator**: Loading Bar and/or Semáforo (traffic light) with ON/OFF toggle in the Controls panel
- **Loading Bar**: Progress bar showing remaining time, with independent position (X/Y) and size settings
- **Semáforo**: Modern traffic light indicator (green/amber/red) with glow effects, independent position (X/Y) and size settings
- **Timer Position & Size**: Adjustable X/Y position and size of the timer on the external monitor
- **Companion module**: Added Loading Bar ON/OFF and Semáforo ON/OFF buttons

## [1.2.0] - 2026-09-10

### New Features
- **Logo Fit Mode**: Added logo display options (Fit/contain, Fill/cover, Stretch/fill) to fill the external monitor screen
- **Custom Quick Presets**: Ability to add custom presets in HH:MM:SS format (e.g., 00:33:15 → "33m15s" button)

### Bug Fixes
- **Display Mode switching**: Fixed a bug where switching between display modes (countdown/count-up/time-of-day/logo) reset or lost the timer state. Now countdown and count-up track their own values independently, so switching views preserves what was happening before the change.

## [1.0.0] - 2026-07-31

### Initial Release

**Core Features:**
- Countdown and count-up timer with configurable presets (00:00, 1m, 5m, 10m, 15m, 30m, 60m, 2h)
- Time of Day display (HH:MM:SS)
- Idle/Logo mode with custom image upload
- External display support: fullscreen presenter window on secondary monitor
- Fallback: resizable window when no external monitor detected
- Messaging system: custom messages with instant trigger
- Quick Messages bank: up to 5 editable messages (add, edit, delete, instant live)
- Audio cues: upload custom sounds for timer end and warning thresholds

**Customization (Settings Modal):**
- Custom font family
- HH and SS toggles (show/hide hours and seconds)
- Configurable colors: Normal, Warning, Danger, Expired
- Adjustable thresholds: Warning (default 120s), Danger (default 30s)
- Stop at Zero: auto-pause countdown at 00:00
- Audio: upload end sound and warning sound, enable/disable toggles

**Integration:**
- Bitfocus Companion / Stream Deck support via `/api/companion` endpoint
- Custom Companion module with 20+ presets across 5 categories
- Full REST API + Socket.IO real-time communication

**Build:**
- Standalone Windows installer (.exe) via electron-builder + NSIS
- Auto-versioning: `npm run build` bumps minor version before compiling
- No runtime dependencies required on target PC

**Branding:**
- smartchoice logo and color scheme
- "Smart Timer Pro" product name
