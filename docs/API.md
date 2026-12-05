# Smart Timer Pro - API Reference

## Base URL

```
http://127.0.0.1:3000
```

All endpoints return plain text or JSON. Without a PIN, no authentication is needed (see
"Access PIN" below).

> **Security note**: requests with a foreign `Origin` header (browser cross-site
> requests) are rejected with `403`. API clients (Companion, curl, OBS) don't
> send an Origin header and work normally.

## Access PIN (optional)

When a PIN is configured in the app (Settings > Security), **every `/api` endpoint
requires `?pin=...` (or the `x-pin` header) and returns `401` otherwise, except the
read-only ones below**. A new endpoint is protected until it is added to that list
(`READ_ONLY_API` in `server.js`, the authoritative copy).

The always-open set, `GET`/`HEAD` only (the same paths with another method still ask
for the PIN; paths are compared in lower case and without a trailing slash):

| Always open |
|---|
| `/api/state`, `/api/companion`, `/api/settings`, `/api/network` |
| `/api/messages`, `/api/messages/full`, `/api/audio`, `/api/agenda`, `/api/presets`, `/api/presets/default` |
| `/api/sync/state`, `/api/log`, `/api/log/export`, `/api/profile/export` |
| `/api/logo/main`, `/api/logo/timer2` (shown with `<img>`, which cannot send a PIN) |

Everything else needs the PIN, including `POST /api/settings`, `GET`/`POST /api/sync/test`,
`/api/profile/import`, `/api/system/logo/upload|clear` and every transport, message,
second timer, sync, preset, agenda, audio and log-clear command.

The PIN is never included in API responses, settings broadcasts or profile exports.

---

## Timer State

### `GET /api/state`

Returns full timer state (the same object the `stateUpdate` socket event carries).

```json
{
  "timeLeft": 600,
  "initialTime": 600,
  "countupTime": 0,
  "isRunning": false,
  "message": "",
  "showMessage": false,
  "mode": "countdown",
  "logo": { "main": 0, "timer2": 0 },
  "alertLevel": "normal",
  "version": "4.1.0",
  "settings": { ... },
  "agendaActive": false,
  "syncTimer": { "timeLeft": 0, "initialTime": 0, "isRunning": false, "following": false, "connected": false, "sourceLabel": "SYNC" },
  "timer2": {
    "mode": "countdown",
    "timeLeft": 600,
    "initialTime": 600,
    "countupTime": 0,
    "isRunning": false,
    "alertLevel": "normal",
    "message": "",
    "showMessage": false
  }
}
```

- `message` / `showMessage` belong to the Main Timer; the second timer has its own in
  `timer2.message` / `timer2.showMessage`.
- `logo` replaces the old `logoData`. It holds one **version number per timer** (`0` = no
  logo; a new number every time that logo changes), not the image. A page fetches the image
  from [`GET /api/logo/:timer`](#logo) when the number changes.
- The agenda fields (`agendaIndex`, `agendaName`, `agendaTimeLeft`, ...), `activeTime`,
  `flashOn` and the remaining fields of `syncTimer` are also part of the object.

### `GET /api/companion`

Optimized state for Companion/Stream Deck integration.

```json
{
  "time": "10:00",
  "running": false,
  "msg_active": false,
  "raw_seconds": 600,
  "over_time": "",
  "mode": "countdown",
  "alertLevel": "normal",
  "messages": ["Wrap Up Now", "Q&A Starting", "5 Minutes Left", "Speak Up"],
  "messageTargets": ["main", "main", "main", "main"],
  "main": { "enabled": true, "name": "", "message": "", "showMessage": false },
  "timer2": {
    "enabled": true, "name": "", "message": "", "showMessage": false,
    "mode": "countdown", "running": false, "alertLevel": "normal",
    "raw_seconds": 600, "time": "10:00", "over_time": ""
  },
  "agendaActive": false,
  "agendaName": "",
  "agendaTimeLeft": 0,
  "agendaTotal": 0,
  "syncEnabled": true,
  "syncTime": 0,
  "syncTimeMs": 0,
  "syncConnected": false,
  "syncRunning": false,
  "syncFollowing": false,
  "syncSource": "SYNC"
}
```

The top-level fields describe the Main Timer, as before. `main` and `timer2` carry each timer's
name, whether it is switched on, and its message; `timer2` also carries its own clock
(`raw_seconds` is the countdown or count-up value by mode, `time` and `over_time` are formatted
like the Main Timer's). `messages` stays a list of strings; `messageTargets` is parallel to it and
holds `main`, `timer2` or `both` for each quick message. `syncEnabled` is the External Sync switch.

### `GET /api/network`

The port and the IPv4 addresses of this computer (internal addresses left out), used to
build the Web Timer link: `{ "port": 3000, "addresses": ["192.168.1.20"] }`.

---

## Transport Controls

| Endpoint | Description |
|---|---|
| `GET /api/start` | Start the timer |
| `GET /api/pause` | Pause the timer |
| `GET /api/toggle_playback` | Toggle between start and pause |
| `GET /api/reset` | Reset to last set time |
| `GET /api/reset?sec=600` | Reset to specific seconds |
| `GET /api/add?sec=60` | Add seconds (negative to subtract) |
| `GET /api/undo` | Undo the last reset / change (`400` when there is nothing to undo) |
| `GET /api/flash?state=on\|off` | Turn the manual FLASH on or off |
| `GET /api/indicator?type=bar\|semaforo&action=on\|off` | Turn the loading bar / semaforo on or off |

## Display Mode

### `GET /api/mode?set=<mode>`

Valid modes:
| Value | Description |
|---|---|
| `countdown` | Countdown timer |
| `countup` | Count-up timer (starts at 0) |
| `timeofday` | Live clock (HH:MM:SS) |
| `logo` | Display the Main Timer's logo |
| `agenda` | Agenda / rundown display |

Anything else answers `400`.

---

## Second Timer

An independent timer with its own output, colors, messages and logo.

| Endpoint | Description |
|---|---|
| `GET /api/timer2/start` | Start the second timer |
| `GET /api/timer2/pause` | Pause the second timer |
| `GET /api/timer2/reset?sec=N` | Reset (default: last set time) |
| `GET /api/timer2/add?sec=N` | Add/subtract N seconds |
| `GET /api/timer2/mode?set=countdown\|countup\|timeofday\|logo` | Change the second timer's mode; `logo` shows the second timer's own logo. Anything else answers `400` |

---

## External Sync Timer

| Endpoint | Description |
|---|---|
| `GET /api/sync/state` | Sync timer state and the provider configuration |
| `GET /api/sync/test` | Live connection test of the **applied** provider settings: `{ "ok": true, "detail": "..." }` |
| `POST /api/sync/test` | Same test with candidate values that are not applied yet. Body: optional `sync*` settings (any other key, or an invalid value, answers `400 invalid_settings`). Nothing is saved |
| `GET /api/sync/start` | Start the local countdown |
| `GET /api/sync/pause` | Pause it |
| `GET /api/sync/reset` | Reset it |
| `GET /api/sync/follow?mode=on\|off\|toggle` | Follow the source ON/OFF (also `value=0\|1`) |
| `GET /api/sync/now` | Grab the current cue time once and count down locally |

---

## Messaging

Each timer has its own message. Every message command takes an optional `target`:

| `target` | Acts on |
|---|---|
| `main` | The Main Timer (the default when `target` is left out) |
| `timer2` | The Second Timer |
| `both` | Both timers |

Any other value answers `400 Invalid target` and changes nothing. A command without `target`
behaves as before the second timer had messages, so existing Companion buttons keep working (`hide` is the exception: it hides every timer).

| Endpoint | Description |
|---|---|
| `GET /api/message/set?text=Hello&target=timer2` | Set the message text |
| `GET /api/message/toggle?target=both` | Show/hide the message. With `both`: hides both when both are shown, otherwise shows both |
| `GET /api/message/hide?target=main` | Force hide the message. Without `target` it hides every timer (hiding is always safe); with `target` only that one |
| `GET /api/message/trigger?index=0` | Trigger a quick message by index (0-4) and show it live. Without `target` it goes to the destination saved with that message; with `target` that one is used instead |

### Quick Messages Management

Up to 5 quick messages; each is saved with a destination (`target`, default `main`).

| Endpoint | Description |
|---|---|
| `GET /api/messages` | The quick messages as a list of strings |
| `GET /api/messages/full` | The quick messages as objects: `[{ "text": "Wrap up", "target": "both" }]` |
| `GET /api/messages/add?text=Hello&target=timer2` | Add a message (max 5; `target` defaults to `main`) |
| `GET /api/messages/edit?index=0&text=New&target=both` | Edit the message at index. `text` and `target` are each optional, but at least one is needed (`400 Missing text or target`) |
| `GET /api/messages/remove?index=0` | Remove the message at index |

---

## Settings

### `GET /api/settings`

Returns the current settings object (without the PIN; `apiPinEnabled` says whether one is set).

### `POST /api/settings`

Update settings. Body: JSON object with any settings fields.

```json
{
  "fontFamily": "Arial, sans-serif",
  "colorNormal": "#10b981",
  "warningThreshold": 120,
  "dangerThreshold": 30,
  "stopAtZero": true,
  "timer2Name": "Stage B",
  "timer2Size": 18
}
```

The request is all or nothing:

- an unknown key or an invalid value answers `400` with
  `{ "error": "invalid_settings", "details": ["..."] }` and nothing is saved;
- switching a timer off (`mainTimerEnabled`, `timer2Enabled` or `syncEnabled` set to `false`)
  while that timer is running answers `400` with `{ "error": "timer_busy", "timer": "main" }`
  (`timer` is `main`, `timer2` or `sync`) and nothing is saved. Switching on is always allowed.

Keys of the second timer and the timer switches (the rules are in `lib/settings-schema.js`):

| Keys | Type |
|---|---|
| `timer2ShowSeconds`, `timer2ShowHours`, `timer2ShowClock` | boolean |
| `timer2ColorNormal`, `timer2ColorWarning`, `timer2ColorDanger`, `timer2ColorExpired`, `timer2BgColor` | color `#RRGGBB` |
| `timer2BgMode` | `color` \| `transparent` |
| `timer2X`, `timer2Y`, `timer2BarX`, `timer2BarY`, `timer2SemaforoX`, `timer2SemaforoY`, `timer2ClockX`, `timer2ClockY` | number, 0-100 (percent of the output) |
| `timer2Size` | number, 4-40 |
| `timer2BarWidth` / `timer2BarHeight` / `timer2SemaforoSize` | number, 5-100 / 4-60 / 20-120 |
| `timer2FontFamily`, `timer2CaptionFont` | string, up to 255 characters |
| `timer2LogoFit` | `contain` \| `cover` \| `fill` |
| `timer2StatusIndicator` | `none` \| `bar` \| `semaforo` |
| `mainTimerName`, `timer2Name` | string, up to 24 characters (what the control panel and the outputs call the timer; empty = default name) |
| `mainTimerEnabled`, `timer2Enabled`, `syncEnabled` | boolean (the on/off switch of each timer; see `timer_busy` above) |
| `timer2WindowX`, `timer2WindowY`, `timer2WindowW`, `timer2WindowH`, `presenter2DisplayId` | where the second timer's Display / Window output opens |

The Main Timer keys have the same names without the `timer2` prefix (`timerX`, `barWidth`,
`logoFit`, ...).

---

## Audio

### `POST /api/audio/upload`

Upload audio file as base64.

```json
{
  "type": "end",
  "audio": "data:audio/mp3;base64,..."
}
```

Valid types: `end`, `warning`, `danger`

### `GET /api/audio/clear?type=end`

Clear uploaded audio.

### `GET /api/audio`

Returns `{ audioEnd: "...", audioWarning: "...", audioDanger: "..." }`

---

## Agenda / Rundown

| Endpoint | Description |
|---|---|
| `GET /api/agenda` | Get agenda items and current session state |
| `POST /api/agenda/add` | Add session `{ "name": "...", "seconds": 300 }` |
| `GET /api/agenda/remove?index=N` | Remove session N |
| `POST /api/agenda/edit` | Edit session `{ "index": N, "name": "...", "seconds": 300 }` |
| `GET /api/agenda/start?index=N` | Start the rundown (optionally at session N) and switch the display to Agenda mode |
| `GET /api/agenda/next` | Skip to the next session |
| `GET /api/agenda/stop` | Stop the rundown |
| `GET /api/agenda/setAutoNext?value=true` | Enable/disable auto-advance |

---

## Presets

| Endpoint | Description |
|---|---|
| `GET /api/presets` | Custom quick presets: `[{ "label": "5m", "seconds": 300 }]` |
| `GET /api/presets/add?sec=N&label=...` | Add a custom preset (`label` optional) |
| `GET /api/presets/remove?index=N` | Remove a custom preset |
| `GET /api/presets/default` | The default presets |
| `GET /api/presets/default/edit?index=N&sec=N&label=...` | Edit a default preset |

---

## Session Log

| Endpoint | Description |
|---|---|
| `GET /api/log` | The session log as JSON (`[{ time, type, label }]`) |
| `GET /api/log/export` | The log as a CSV download |
| `GET /api/log/clear` | Clear the log |

---

## Event Profiles

### `GET /api/profile/export`

Downloads a JSON file with `settings`, `quickMessages` (strings), `quickMessageTargets` (the
destination of each message, same order), `logoData` (Main Timer logo) and `logo2Data`
(Second Timer logo).

### `POST /api/profile/import`

Imports a previously exported profile (JSON body). A profile without `quickMessageTargets`
sends every message to the Main Timer; one without `logo2Data` leaves the second logo as it is.

---

## Logo

Each timer has its own logo: `main` (the Main Timer) and `timer2` (the Second Timer).

### `POST /api/system/logo/upload?timer=main|timer2`

Upload a logo image as a base64 data URL. `timer` defaults to `main`; an unknown timer answers
`400 Unknown timer`. A body whose `image` is not a `data:image/...;base64,...` URL answers `400`.

```json
{
  "image": "data:image/png;base64,..."
}
```

### `GET /api/system/logo/clear?timer=main|timer2`

Remove that timer's logo (`timer` defaults to `main`).

### `GET /api/logo/:timer`

The logo as an image (`:timer` is `main` or `timer2`), so a page can use it as
`<img src="/api/logo/timer2?v=<version>">`. Answers `404` while that timer has no logo. It
needs no PIN, but only for these two paths; uploading and clearing stay protected. The
version number to put in `?v=` is in `state.logo`.

---

## Socket.IO Events

### Server → Client

| Event | Payload | Frequency |
|---|---|---|
| `stateUpdate` | Full state object | Every 1 second (when running), or on any state change |
| `messagesUpdate` | String array | When the messages list changes |
| `messagesFull` | `[{ text, target }]` | Together with every `messagesUpdate` (the same list with each message's destination) |
| `settingsUpdate` | Settings object | On connection and when settings change |
| `audioUpdate` | `{audioEnd, audioWarning, audioDanger}` | When audio files change |
| `audioTrigger` | `{type: "end"\|"warning"\|"danger"}` | When timer crosses thresholds |
| `sessionLogUpdate` | `{time, type, label}` | When an entry is added to the session log |

### Connection

On new Socket.IO connection, the server automatically sends:
1. `stateUpdate` - current timer state
2. `messagesUpdate` - current quick messages (strings)
3. `messagesFull` - current quick messages with their destinations
4. `settingsUpdate` - current settings
5. `audioUpdate` - current audio data
