# Smart Timer Pro

Professional Stage Timer for Windows and macOS -- developed for **smartchoice**.

[![Licença](https://img.shields.io/badge/Licen%C3%A7a-Propriet%C3%A1ria-blue.svg)](LICENSE)
[![Versão](https://img.shields.io/badge/Vers%C3%A3o-4.1.1-green.svg)](https://github.com/sharillas/Smart-Timer-Pro/releases)
[![Windows](https://img.shields.io/badge/Windows-x64-lightgrey.svg)](https://github.com/sharillas/Smart-Timer-Pro)
[![macOS](https://img.shields.io/badge/macOS-Intel%20%2B%20Apple%20Silicon-lightgrey.svg)](https://github.com/sharillas/Smart-Timer-Pro)
[![Electron](https://img.shields.io/badge/Electron-28-blue.svg)](https://www.electronjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.7-black.svg)](https://socket.io/)
[![Companion](https://img.shields.io/badge/Companion-Module-orange.svg)](https://github.com/sharillas/Smart-Timer-Pro/tree/master/companion/smart-timer-pro)

A full-featured countdown/count-up timer for live events, conferences, and stage productions. Built with Electron + Node.js, installable as a standalone app on Windows and macOS.

## Screenshots

### GUI - Controller
Operator window: one strip per timer (Main, Second, External Sync) with START/PAUSE/RESET, modes, screen elements and Output row; presets, agenda, messaging with a destination per message, a logo per timer, the Live Monitor (here showing the Second Timer) and the always-open settings column on the right.

![GUI Controller](assets/screenshot_GUI_1.png)

### GUI - Agenda Live
Agenda/rundown running: session timeline, "now playing" card, a message live on both timers (A+B badge) and Semáforo on.

![GUI Agenda Live](assets/screenshot_GUI_2.png)

### Settings Column
Always-open settings column in four sections (Main Timer, Second Timer, External Sync, System) with collapsible groups; every timer has its own font, position, colors, background, logo, messages, loading bar, semáforo and clock. Changes only take effect with APPLY (DISCARD drops them).

![Settings](assets/screenshot_settings.png)

### Presenter - Countdown
External display in countdown mode.

![Presenter Countdown](assets/screenshot_presenter.png)

### Presenter - Warning + Semáforo + Message
Warning color, live message and the Semáforo indicator on the external display.

![Presenter Semáforo](assets/screenshot_External_Monitor_Smaforo.png)

### External Sync Timer Display
Second presenter window that follows the remaining time of a cue running in Resolume Arena, Pixera or WATCHOUT (timecode font, SYNC badge).

![External Sync Presenter](assets/screenshot_sync_presenter.png)

### Second Timer Display
Independent second timer running on its own display output (countdown / count-up / time of day / logo), with its own colors, bar, semaforo, clock, message and logo.

![Second Timer Presenter](assets/screenshot_timer2_presenter.png)

### Second Timer - Logo
The Second Timer has its own Logo mode and its own logo, independent from the Main Timer.

![Second Timer Logo](assets/screenshot_timer2_logo.png)

### Web Timer / remote page (phone/tablet)
The WEB TIMER button of each timer opens its output page in the browser (`/presenter.html`, `?view=timer2`, `?view=sync`); its menu copies the link for another device. The lightweight remote page at `/remote.html` has START/PAUSE, RESET, +1m/-1m and message toggle.

![Web Timer](assets/screenshot_remote.png)

### Companion Module - Preset Buttons
Stream Deck presets via Bitfocus Companion 5.0 or later (module API 2.x). Every button keeps its icon and gains a coloured border: blue for Timer A (Main), violet for Timer B (Second), teal for External Sync. Both timers have their own full set of presets, and the same buttons work on a Stream Deck and on the web emulator buttons. The install and the preset list are in [docs/COMPANION.md](docs/COMPANION.md).

![Companion Module](assets/screenshot_Companion_Module.png)

#### Borders that follow the state of the timer
The border turns green while the timer runs, yellow in warning, orange in danger, red when it has expired and grey when the timer is switched off. Every button of a timer follows its colour, so the state shows on the whole page at a glance.

![Companion Module - states](assets/screenshot_Companion_states.png)

#### Messages with a destination
Show or hide a message on Timer A, Timer B or both (A+B); the border turns blue while the message is on screen. The five quick messages show their text and their destination on the button, and A+B has its own Start, Pause and Reset.

![Companion Module - messages](assets/screenshot_Companion_messages.png)

#### External Sync
Follow, Sync now, Start, Pause and Reset for the External Sync timer, and its clock as HH : MM : SS : MS buttons. The border turns blue while it follows the source and red when the signal is lost.

![Companion Module - External Sync](assets/screenshot_Companion_sync.png)

#### Agenda and status indicators
Start a session, go to the next one, stop the rundown and show the time left and the session name; Bar and Semáforo on or off, and the AGENDA display mode.

![Companion Module - Agenda](assets/screenshot_Companion_agenda.png)

> The Companion images are drawn from the module's own presets (icons, borders, variables and feedbacks) with `node scripts/render-companion-previews.js` (needs the `playwright` package and a Chromium).

> Screenshots can be regenerated with `npx electron scripts/capture-screenshots.js` (starts a temporary server with demo data and captures all pages).

## Features

| Feature | Description |
|---|---|
| **Countdown / Count-Up** | Timer with HH:MM:SS or MM:SS display |
| **Second Timer** | Independent second timer (countdown / count-up / time of day / logo) running simultaneously on its own display output or window, with its own name, colors, background, position, size, loading bar, semaforo, clock, messages and logo; every timer has an on/off switch (a running timer cannot be switched off) |
| **Time of Day** | Live clock display (HH:MM:SS) |
| **Idle / Logo** | One logo per timer (Main and Second), shown in each timer's Logo mode |
| **Outputs** | Every timer strip has an Output row: **Display** (fullscreen on an external monitor/projector, primary display never used), **Window** (resizable window, for when there is no external monitor) and **Web Timer** (the timer's page in the browser, link copyable) |
| **Live Monitor** | Preview of the Main or the Second Timer (selector on the card) |
| **Resizable Columns** | Drag the subtle dividers to resize the three interface columns (persisted between sessions) |
| **Settings Column** | Always-open settings column with accordion groups and an APPLY button (changes take effect on apply) |
| **Graphite Skin** | Clean professional dark graphite theme (built-in, no picker) |
| **Show Clock** | Clock overlay on the presenter with configurable position (X/Y %) |
| **Messaging** | Custom messages with instant trigger to the presenter; each message goes to the Main Timer, the Second Timer or both |
| **Quick Messages** | Bank of up to 5 editable messages, each saved with its destination (add, edit, delete, instant live) |
| **Audio Cues** | Upload custom sounds for timer end and warning thresholds |
| **Preset Badges** | Auto-formatted time badges ("01 Min", "10 Min", "02 H", "45 Seg") |
| **Stop at Zero** | Auto-pause countdown at 00:00 (configurable) |
| **Expired Flash** | Flash on expiry (3x/6x/8x/infinite) + manual FLASH button |
| **Visual Presets** | 4 slots to save/apply the current look (background, fonts, colors, timer size) |
| **External Sync Timer** | Second timer that follows the remaining time of a cue in **Resolume Arena** (REST), **Pixera** (TCP API) or **WATCHOUT** (HTTP/OSC) — shown on its own display with timecode font, SYNC/NO SIGNAL badge and TEST CONNECTION diagnostics |
| **Bitfocus Companion** | Stream Deck integration (Companion 5.0+) via `/api/companion`: both timers, message destinations, state borders, External Sync and HH:MM:SS:MS presets |
| **Agenda / Rundown** | Session list with per-session countdown, auto-advance and visual timeline |
| **Session Log** | Records all timer events; CSV export for reporting |
| **Event Profiles** | Export/import full event setup (settings, messages, presets, agenda, logo) |
| **Access PIN** | Optional PIN: when set, every API command asks for it; only the read-only routes (state, displays, logos) stay open |
| **OBS Integration** | Browser source with transparent overlay mode (see `docs/OBS.md`) |
| **OSC Output** | Send timer events to lighting consoles (GrandMA, ETC, ...) |
| **Webhooks** | HTTP callbacks on timer events (vMix, automation, ...) |
| **Web Timer** | Each timer's page in the browser (`/presenter.html`, `?view=timer2`, `?view=sync`), and `/remote.html` for phone/tablet control |
| **Multi-language** | English / Português |
| **Undo** | Ctrl+Z reverts the last action |
| **Keyboard Shortcuts** | Space = GO/PAUSE, R = RESET, M = message toggle (configurable) |
| **System Tray** | Close to tray with quick controls; timer keeps running |
| **Updates** | Manual update check via Settings > Updates (no automatic checks) |
| **Windows + macOS** | Standalone installer on Windows (`.exe`) and macOS (`.dmg`/`.zip`, Intel + Apple Silicon) -- no Node.js or Electron needed on the target machine |

## Tech Stack

| Layer | Technology |
|---|---|
| Desktop Shell | Electron 28 |
| Backend | Node.js + Express |
| Real-time | Socket.IO |
| Frontend | Vanilla HTML/CSS/JS |
| Installer | electron-builder (NSIS on Windows, DMG/ZIP on macOS) |

## Project Structure

```
Smart-Timer-Pro/
├── main.js                  # Electron main process (window management, tray, updates)
├── preload.js               # IPC bridge for renderer
├── server.js                # Express + Socket.IO backend (port 3000)
├── lib/                     # settings-schema.js (validation of every setting), outputs.js (Display / Window outputs)
├── package.json             # Dependencies & electron-builder config
├── .gitignore
├── assets/
│   ├── icon.svg             # Vector icon source
│   ├── icon-white.svg       # Vector icon source (white, in-app header)
│   ├── icon.png             # App window / tray icon
│   ├── icon.ico             # Windows installer / exe / shortcuts icon
│   ├── icon.icns            # macOS app icon
│   └── screenshot_*.png     # README screenshots
├── scripts/
│   ├── make-icon.js         # Generates icon.png / icon.ico / icon.icns / logo.png / favicons (npm run icon)
│   ├── capture-screenshots.js
│   ├── render-companion-previews.js  # Draws the Companion preset buttons for the README
│   ├── build-installer.js
│   └── after-pack.js        # Patches the Windows exe icon after packaging
├── companion/
│   └── smart-timer-pro/     # Bitfocus Companion module
├── docs/                    # CHANGELOG, DEVELOPMENT, API, COMPANION, OBS, OPERATOR_GUIDE, SYNC_GUIDE
└── public/
    ├── index.html           # Moderator control panel
    ├── presenter.html       # Fullscreen presenter view (?view=sync / ?view=timer2)
    ├── remote.html          # Mobile remote control
    ├── js/timer-view.js     # One normalized view per timer, shared by the output and the Live Monitor
    ├── favicon-16.png / favicon-32.png
    └── images/
        └── logo.png         # In-app header logo (white)
```

## API Endpoints

Full reference: `docs/API.md`. With an Access PIN set, every endpoint needs `?pin=...` except the read-only ones listed there.

### Timer Control
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/start` | Start timer |
| GET | `/api/pause` | Pause timer |
| GET | `/api/toggle_playback` | Toggle start/pause |
| GET | `/api/reset?sec=N` | Reset to N seconds |
| GET | `/api/add?sec=N` | Add/subtract N seconds |
| GET | `/api/mode?set=countdown\|countup\|timeofday\|logo\|agenda` | Change display mode |
| GET | `/api/undo` | Undo the last change |
| GET | `/api/network` | Port and IPv4 addresses of this computer (Web Timer link) |

### Messaging
`target=main|timer2|both` chooses the timer (default `main`; `trigger` defaults to the destination saved with the message).

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/message/set?text=...&target=...` | Set message text |
| GET | `/api/message/toggle?target=...` | Show/hide message |
| GET | `/api/message/trigger?index=N&target=...` | Trigger quick message (0-4) |
| GET | `/api/message/hide?target=...` | Hide message |
| GET | `/api/messages` | List quick messages (strings) |
| GET | `/api/messages/full` | List quick messages with their destination (`[{text, target}]`) |
| GET | `/api/messages/add?text=...&target=...` | Add quick message (max 5) |
| GET | `/api/messages/edit?index=N&text=...&target=...` | Edit quick message (text and/or target) |
| GET | `/api/messages/remove?index=N` | Remove quick message |

### Settings & Audio
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/settings` | Get all settings |
| POST | `/api/settings` | Update settings (JSON body) |
| POST | `/api/audio/upload` | Upload audio `{type:"end\|warning", audio:"base64..."}` |
| GET | `/api/audio/clear?type=end\|warning` | Clear audio |
| GET | `/api/audio` | Get audio data |

### Logo
One logo per timer: `timer=main|timer2` (default `main`).

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/system/logo/upload?timer=...` | Upload logo (`{"image":"data:image/png;base64,..."}`) |
| GET | `/api/system/logo/clear?timer=...` | Clear logo |
| GET | `/api/logo/main` / `/api/logo/timer2` | The logo as an image (404 when there is none; open even with a PIN) |

### Companion (Stream Deck)
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/companion` | Full state for Bitfocus Companion integration (incl. external sync timer) |

### External Sync Timer
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/sync/state` | Sync timer state + provider config |
| GET | `/api/sync/test` | Live connection test to the configured provider (diagnostics) |
| POST | `/api/sync/test` | Same test with `sync*` values that are not applied yet (JSON body) |
| GET | `/api/sync/start` | Start the local countdown of the sync timer |
| GET | `/api/sync/pause` | Pause the sync timer |
| GET | `/api/sync/reset` | Reset the sync timer |
| GET | `/api/sync/follow?value=0\|1` | Follow ON/OFF (also accepts `mode=toggle\|on\|off`) |
| GET | `/api/sync/now` | Grab the current cue time once and count down locally |

> Providers: **Resolume Arena 7** (REST, port 8080), **Pixera** (JSON-RPC 2.0 over TCP, JSON/TCP(dl) or JSON/TCP), **Pixera/WATCHOUT (HTTP)** (generic JSON GET), **OSC** (UDP listener). Setup guide: `docs/SYNC_GUIDE.md` or the GUIDE button in the app.

### Second Timer
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/timer2/start` | Start the second timer |
| GET | `/api/timer2/pause` | Pause the second timer |
| GET | `/api/timer2/reset?sec=N` | Reset the second timer (default: last set time) |
| GET | `/api/timer2/add?sec=N` | Add/subtract N seconds |
| GET | `/api/timer2/mode?set=countdown\|countup\|timeofday\|logo` | Change second timer mode |

## Socket.IO Events

### Server → Client
| Event | Payload | Description |
|---|---|---|
| `stateUpdate` | Full state object | Timer state changes (every second) |
| `messagesUpdate` | String array | Quick messages list changed |
| `messagesFull` | `[{text, target}]` | The same list with each message's destination |
| `settingsUpdate` | Settings object | Settings changed |
| `audioUpdate` | `{audioEnd, audioWarning, audioDanger}` | Audio files updated |
| `audioTrigger` | `{type: "end"\|"warning"\|"danger"}` | Trigger audio playback |

### Client → Server
| Event | Description |
|---|---|
| `connection` | Auto-receives current state, messages (`messagesUpdate`, `messagesFull`), settings, audio |

## Settings Schema

```json
{
  "fontFamily": "'Courier New', monospace",
  "colorNormal": "#10b981",
  "colorWarning": "#f59e0b",
  "colorDanger": "#f97316",
  "colorExpired": "#ef4444",
  "showHours": true,
  "showSeconds": true,
  "warningThreshold": 120,
  "dangerThreshold": 30,
  "stopAtZero": true,
  "audioEndEnabled": true,
  "audioWarningEnabled": true,
  "showClock": false,
  "clockX": 96,
  "clockY": 4,
  "syncProvider": "none",
  "syncHost": "",
  "syncPixeraPort": 4023,
  "syncPixeraTimeline": "Timeline 1",
  "syncOscPort": 9001
}
```

The installer is standalone -- no Node.js, Electron, or any runtime required on the target PC.

## Installation

### Windows
1. Run `Smart Timer Pro Setup 4.1.1.exe`
2. Follow the installer wizard
3. Launch from desktop shortcut or Start Menu

### macOS
1. Open the `.dmg` (Intel or Apple Silicon) and drag Smart Timer Pro to Applications
2. First launch: right-click → Open (Gatekeeper, unsigned build)

## Data Storage

User data (settings, messages, logos, audio) is stored in:
- Electron: `%APPDATA%/smart-timer-pro/` (Windows) / `~/Library/Application Support/smart-timer-pro/` (macOS)
- Standalone server: project directory

## License

Este projeto é de **software proprietário** — `Copyright © 2026 Nelson Teixeira`. Todos os direitos reservados.

Desenvolvido por **Nelson Teixeira** para a **smartchoice**. Consulte o ficheiro [LICENSE](LICENSE) para os termos completos de utilização.
