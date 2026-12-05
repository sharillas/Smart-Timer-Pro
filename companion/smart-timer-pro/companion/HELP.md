# Smart Timer Pro - Companion Module

Control the **Smart Timer Pro** stage timer from an Elgato Stream Deck or the Companion web emulator.

**Requires Bitfocus Companion 5.0 or later.** The full guide is in `docs/COMPANION.md` of the Smart Timer Pro repository.

## Quick Start

1. Add a connection: search "Smart Timer Pro", enter the IP of the PC running the app (`127.0.0.1` on the same PC), port 3000
2. PIN: leave empty unless you set an access PIN in the app (Settings > Security); a wrong PIN shows "Authentication failure"
3. Drag presets from **Timer A (Main)**, **Timer B (Second)**, **A + B**, **Messages**, **External Sync**, **Agenda** and **Displays** onto your buttons

## Buttons

Each button has an icon, a label and a coloured border:

- **Blue** border: Timer A. **Violet**: Timer B. **Teal**: External Sync
- The border turns **green** while the timer runs, **yellow** in warning, **orange** in danger, **red** when expired and **grey** when the timer is switched off
- Message buttons turn **blue** while a message is on screen and show where it goes (A, B or A+B)
- External Sync buttons turn **red** when the signal is lost

## Actions

Most actions have a **Timer** option: Main Timer (A), Second Timer (B) or Both (A+B). Quick messages can also be sent to the destination they were saved with.

## External Sync

The app follows the remaining time of a cue in Resolume, Pixera, WATCHOUT or OSC. **Follow** keeps the sync timer in step with the cue, **Sync Now** grabs its time once, **Start / Pause / Reset** control the sync timer. See `docs/SYNC_GUIDE.md`.

## Variables

`time`, `hours`, `minutes`, `seconds` for Timer A; `t2_time`, `t2_hours`, `t2_minutes`, `t2_seconds` for Timer B; `main_state` and `t2_state` (`off`, `idle`, `normal`, `warning`, `danger`, `expired`); `msg_1` ... `msg_10` and `msg_1_target` ... `msg_10_target`; `agenda_*`; `sync_*`.

## Support

For issues or feature requests, contact smartchoice.
