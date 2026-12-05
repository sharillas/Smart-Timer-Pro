# Smart Timer Pro - Companion Module

Control **Smart Timer Pro** from an Elgato Stream Deck (or the Companion web emulator) with Bitfocus Companion.

From Smart Timer Pro 4.1 the module is built for **Companion 5.0 or later**. It controls both timers (A = Main Timer, B = Second Timer), sends messages to the timer you choose, and every button keeps its icon and shows the state of the timer with a coloured border.

## Requirements

- **Bitfocus Companion 5.0 or later** (the module does not load in Companion 4)
- Smart Timer Pro 4.0 or later on the same network (4.1 for the Second Timer data and the message destinations; with 4.0 the Second Timer buttons work, but their clock stays at 00:00 and their border stays grey)
- Elgato Stream Deck, or the Companion web buttons emulator

## Installation

1. Download `companion-module-smart-timer-pro-<version>.tgz` from the [latest release](https://github.com/sharillas/Smart-Timer-Pro/releases)
2. In Companion: **Modules > Import module package**, pick the `.tgz`
3. Add a connection (below)

To build the package yourself: `cd companion/smart-timer-pro && npm install && npm run build`.

## Configuration

1. In Companion open **Connections > Add connection** and search for **Smart Timer Pro**
2. **IP address**: the PC running Smart Timer Pro (`127.0.0.1` if Companion runs on the same PC)
3. **Port**: `3000` (default)
4. **PIN**: leave empty unless you set an access PIN in the app (Settings > Security); then enter the same PIN
5. Save. The status turns green when connected.

The host, port and PIN take effect as soon as you save them. A wrong PIN shows **Authentication failure** on the connection (the status polling needs no PIN, so the status is green until the first command is refused).

## Buttons: icons and borders

Every preset is a layered button: a dark face, a white icon (the clock buttons have none), a label and a **border**. The border colour tells you which timer a button belongs to and what that timer is doing:

| Border | Meaning |
|---|---|
| Blue | Timer A (Main Timer) |
| Violet | Timer B (Second Timer) |
| Teal | External Sync |
| Green | The timer is running |
| Yellow | Warning threshold reached |
| Orange | Danger threshold reached |
| Red | The timer has expired (External Sync: signal lost) |
| Grey | The timer is switched off in the app |
| Blue (message buttons) | A message is on screen |

Message, A + B and Hide buttons rest on a white border so the blue "message on screen" is visible.

## Actions

Actions that work on a timer have a **Timer** option: **Main Timer (A)**, **Second Timer (B)** or **Both (A+B)**. It defaults to Main Timer, so buttons you made with Smart Timer Pro 4.0 keep working as before.

| Action | Description |
|---|---|
| Toggle Start / Pause | Start or pause. On Both: if either timer runs, pause both; otherwise start both |
| Start Timer / Pause Timer | Start or pause |
| Reset Timer | Reset to a number of seconds |
| Reset to Last Set Time | Back to the time last set |
| Add/Subtract Time | Adjust by +/- seconds |
| Set Display Mode | Countdown, Count-Up, Time of Day, Idle/Logo, Agenda (Main Timer only) |
| Toggle Message On/Off, Hide Message | Show or hide the message of the chosen timer(s) |
| Trigger Instant Message by Slot | Quick message 1-5. **Show on**: where the message was saved to go, or Main, Second or Both. An empty slot does nothing |
| Loading Bar / Semaforo | Status indicators of the Main Timer |
| Undo Last Change | Undo the last change in the app |
| Agenda - Start / Next / Stop | Run the rundown |
| External Sync - Start / Pause / Reset / Follow / Sync Now | Control the External Sync timer |

## Feedbacks

| Feedback | True when |
|---|---|
| Timer is running / in warning / in danger / expired / switched off | The chosen timer (A or B) is in that state |
| `message_live` - A message is on screen | The chosen timer shows a message; with a **slot** it must be that quick message; on Both it needs both timers |
| External Sync - Follow ON | The sync timer follows the external source |
| External Sync - Signal Lost | The external source is not connected |
| Auto-Color Timer Button, Message Active Background | Kept from the previous module so saved buttons keep working |

## Presets

Presets are grouped in the Companion button list:

| Section | Buttons |
|---|---|
| **Timer A (Main)** | Start / Pause (shows the time), Start, Pause, Reset; 1, 5, 10, 15, 30, 60 min; -1 / +1 min, Undo; Countdown, Count Up, Clock, Logo, Agenda; Bar and Semaforo on/off |
| **Timer B (Second)** | The same buttons without Agenda, the indicators and Undo |
| **A + B** | Start both, Pause both, Reset both |
| **Messages** | Hide all, toggle on A / B / A+B, quick messages 1-5 (text and destination A, B or A+B shown on the button) |
| **External Sync** | Follow, Sync Now, Start, Pause, Reset and the HH / MM / SS / MS clock |
| **Agenda** | Start, Next, Stop and a session + time display |
| **Displays** | Hours, minutes and seconds of each timer as separate buttons |

### External Sync buttons

External Sync makes Smart Timer Pro follow the remaining time of a cue running in another program (Resolume Arena, Pixera, WATCHOUT or OSC).

- **Follow** turns following on or off. While on, the sync timer mirrors the external cue continuously (blue border).
- **Sync Now** grabs the external cue's time once, without turning Follow on.
- **Start / Pause / Reset** control the sync timer itself.
- The clock buttons show its time. A **red border** means no signal from the external program.

### Presets of the previous module

Preset ids changed (they are catalogue entries; buttons you already placed are not touched):

| Previous | Now |
|---|---|
| Smart Timer Button, GO, Pause, Reset Time | Timer A - Start / Pause, Start, Pause, Reset |
| Toggle Message, Trigger Quick Message 1-5 | Messages - Toggle message on Timer A, Quick message 1-5 |
| Display modes, Quick times, +1 / -1 minute, indicators | Timer A - the same buttons |
| Timer display HH / MM / SS | Displays - Timer A |
| Agenda, External Sync | Same names |

Buttons saved with the previous module are upgraded when Companion loads this one: they act on the Main Timer, and the old Hide Message button keeps hiding the message on both timers.

## Variables

Use them in button text, e.g. `$(smart-timer-pro:t2_time)`.

| Variable | Value |
|---|---|
| `time`, `raw_seconds`, `over_time`, `mode`, `hours`, `minutes`, `seconds`, `sign` | Main Timer clock (as in the previous module) |
| `main_state`, `main_name` | Main Timer state (`off`, `idle`, `normal`, `warning`, `danger`, `expired`) and name |
| `t2_time`, `t2_raw_seconds`, `t2_over_time`, `t2_mode`, `t2_sign`, `t2_hours`, `t2_minutes`, `t2_seconds` | Second Timer clock |
| `t2_state`, `t2_enabled`, `t2_name` | Second Timer state, `true`/`false` and name |
| `msg_main`, `msg_t2` | Message on each timer |
| `msg_1` ... `msg_10` | Quick message texts (`(Empty Slot)` when empty) |
| `msg_1_target` ... `msg_10_target` | Destination of each quick message: `A`, `B` or `A+B` (empty for an empty slot) |
| `agenda_name`, `agenda_time`, `agenda_total` | Agenda session |
| `sync_time`, `sync_hours`, `sync_minutes`, `sync_seconds`, `sync_ms`, `sync_source`, `sync_connected` | External Sync |

## Verification checklist for Companion 5

The look of the buttons can only be judged on real hardware. After installing, check:

1. The connection status is green (stop Smart Timer Pro: it turns red; start it again: green)
2. Drag one button of each family (Timer A, Timer B, A + B, Messages, External Sync, Agenda, Displays) to the Stream Deck and to the web emulator
3. On both, the icon, the label and the border are readable at 72 x 72 pixels, and the border is thick enough to read across a room. If not, the numbers to change are in `lib/presets.js` (`LAYOUT`)
4. Start Timer A and Timer B: the borders turn green; let one reach warning, danger and expired: yellow, orange, red; switch a timer off in the app: grey
5. Send a quick message to A, to B and to A+B: the message buttons turn blue only for the timers that show it, and the button shows the destination letter
6. An empty quick message slot shows `(Empty Slot)` and does nothing when pressed
7. Set a PIN in the app and enter a wrong one in the connection: pressing a button turns the connection to **Authentication failure**; the right PIN and a new press clear it
8. Change the port or the PIN in the connection and save: the buttons work at once, without restarting Companion
9. Open a page you built with Smart Timer Pro 4.0: its buttons still work and act on Timer A

## Troubleshooting

| Issue | Solution |
|---|---|
| Module not found | Companion 5.0 or later is needed; import the `.tgz` from the release |
| Connection failure | Check the IP and that Smart Timer Pro is running. Try `http://<ip>:3000/api/companion` in a browser |
| Authentication failure | The PIN in the connection does not match the app's PIN |
| Second Timer buttons stay grey | The Second Timer is switched off in the app, or the app is older than 4.1 |
| Variables not updating | The module polls every 300 ms; check the network |
