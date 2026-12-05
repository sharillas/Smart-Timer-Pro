'use strict';

// Which API calls an action sends. Pure: it only looks at the options and the last status.
// Paths are relative to /api/. An empty list means "send nothing".

const MESSAGE_TARGETS = ['main', 'timer2', 'both'];

// 'main' | 'timer2' | 'both'; an action saved before the Timer option existed acts on the Main Timer
const timerOf = (options) => (options && MESSAGE_TARGETS.includes(options.timer) ? options.timer : 'main');

// the endpoint of one timer: the Main Timer's live at /api/<name>, the second timer's at /api/timer2/<name>
const mainPath = (p) => p;
const t2Path = (p) => 'timer2/' + p;

// `both` leaves out a timer the app reports as switched off (a hidden timer must not be started);
// without the second-timer data (an older app) both are sent
function perTimer(timer, path, status) {
    if (timer === 'main') return [mainPath(path)];
    if (timer === 'timer2') return [t2Path(path)];
    const paths = [];
    if (!(status && status.main && status.main.enabled === false)) paths.push(mainPath(path));
    if (!(status && status.timer2 && status.timer2.enabled === false)) paths.push(t2Path(path));
    return paths;
}

function commandsFor(actionId, options, status) {
    const o = options || {};
    const timer = timerOf(o);

    switch (actionId) {
        case 'toggle_playback': {
            if (timer === 'main') return ['toggle_playback'];
            const running = (status && status.timer2 && status.timer2.running) || false;
            if (timer === 'timer2') return [running ? t2Path('pause') : t2Path('start')];
            const anyRunning = running || !!(status && status.main && status.main.running);
            return perTimer('both', anyRunning ? 'pause' : 'start', status);
        }
        case 'start':
        case 'pause':
            return perTimer(timer, actionId, status);
        case 'reset':
            return perTimer(timer, `reset?sec=${o.sec}`, status);
        case 'reset_last':
            return perTimer(timer, 'reset', status);
        case 'add':
            return perTimer(timer, `add?sec=${o.sec}`, status);
        case 'set_mode':
            // Agenda belongs to the Main Timer only
            if (o.mode === 'agenda') return timer === 'timer2' ? [] : [mainPath('mode?set=agenda')];
            return perTimer(timer, `mode?set=${o.mode}`, status);
        case 'toggle_msg':
            return [timer === 'main' ? 'message/toggle' : `message/toggle?target=${timer}`];
        case 'hide_msg':
            return [`message/hide?target=${timer}`];
        case 'trigger_msg': {
            const index = Number(o.slot) - 1;
            const messages = (status && status.messages) || [];
            if (!(index >= 0 && index < messages.length)) return [];
            const dest = MESSAGE_TARGETS.includes(o.destination) ? o.destination : null;
            return [`message/trigger?index=${index}${dest ? '&target=' + dest : ''}`];
        }
        case 'set_indicator':
            return [`indicator?type=${o.type}&action=${o.action}`];
        case 'agenda_start': {
            const idx = o.index;
            return [`agenda/start${idx !== undefined && idx !== null && idx !== '' ? '?index=' + idx : ''}`];
        }
        case 'agenda_next':
            return ['agenda/next'];
        case 'agenda_stop':
            return ['agenda/stop'];
        case 'sync_start':
            return ['sync/start'];
        case 'sync_pause':
            return ['sync/pause'];
        case 'sync_reset':
            return ['sync/reset'];
        case 'sync_follow':
            return [`sync/follow?mode=${o.mode}`];
        case 'sync_now':
            return ['sync/now'];
        case 'undo':
            return ['undo'];
        default:
            return [];
    }
}

module.exports = { commandsFor, timerOf };
