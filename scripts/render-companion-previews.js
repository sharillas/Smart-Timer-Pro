'use strict';

// Draws the Companion module's preset buttons as PNG previews for the README (assets/screenshot_Companion_*.png).
// The buttons come from the module's own preset definitions, variables and feedbacks, drawn at 72x72 the way the
// layered elements describe them. It is a preview of the definitions, not a capture from Companion itself.
//
// Usage: node scripts/render-companion-previews.js [output folder]   (needs the "playwright" package and a Chromium)

const fs = require('fs');
const path = require('path');

const MODULE = path.join(__dirname, '..', 'companion', 'smart-timer-pro');
const { buildPresets } = require(path.join(MODULE, 'lib', 'presets'));
const { normalizeStatus } = require(path.join(MODULE, 'lib', 'status'));
const { variableValues } = require(path.join(MODULE, 'lib', 'variables'));

const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', 'assets'));
const SIZE = 72; // a Stream Deck / emulator button, in pixels
const GAP = 8;
const { presets } = buildPresets();

// the demo values the variables take in the previews
const status = normalizeStatus({
    mode: 'countdown',
    running: true,
    raw_seconds: 272,
    time: '04:32',
    alertLevel: 'normal',
    main: { name: 'Main', enabled: true, message: 'Wrap up', showMessage: false },
    timer2: { name: 'Second', enabled: true, mode: 'countdown', running: false, raw_seconds: 600, time: '10:00', alertLevel: 'normal', message: '', showMessage: false },
    messages: ['Wrap up in 5', 'Q&A starts', 'Speak up', 'Break 10 min', 'Thank you'],
    messageTargets: ['main', 'both', 'timer2', 'both', 'main'],
    syncEnabled: true, syncConnected: true, syncFollowing: true, syncRunning: true, syncSource: 'OSC', syncTimeMs: 3723450,
    agendaActive: true, agendaName: 'Keynote', agendaTimeLeft: 1325, agendaTotal: 1800,
});
const VALUES = variableValues(status);
const resolve = (text) => String(text).replace(/\$\(smart-timer-pro:([a-z0-9_]+)\)/g, (_, id) => (id in VALUES ? String(VALUES[id]) : ''));

const hex = (n) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_FEEDBACK = { running: 'timer_running', warning: 'timer_warning', danger: 'timer_danger', expired: 'timer_expired', off: 'timer_disabled' };

// what is true in a picture: the state of each timer, the messages on screen, follow, signal lost
function isActive(fb, scene) {
    const o = fb.options || {};
    if (STATE_FEEDBACK[scene.timers[o.timer]] === fb.feedbackId) return true;
    if (fb.feedbackId === 'message_live') return scene.live.includes(`${o.timer}:${o.slot}`);
    if (fb.feedbackId === 'sync_follow_state') return !!scene.follow;
    if (fb.feedbackId === 'sync_connected_state') return !!scene.lost;
    return false;
}

function buttonHtml(id, scene = {}) {
    const preset = presets[id];
    if (!preset) throw new Error('unknown preset ' + id);
    const sc = { timers: {}, live: [], ...scene };
    // a later active feedback wins, as in Companion
    const overrides = {};
    preset.feedbacks.filter((fb) => isActive(fb, sc)).forEach((fb) => {
        fb.styleOverrides.forEach((o) => { overrides[`${o.elementId}.${o.elementProperty}`] = o.override; });
    });
    const parts = preset.elements.map((el) => {
        const box = `left:${el.x}%;top:${el.y}%;width:${el.width}%;height:${el.height}%`;
        if (el.type === 'box') {
            const colour = overrides[`${el.id}.borderColor`] !== undefined ? overrides[`${el.id}.borderColor`] : el.borderColor;
            return `<div style="${box};background:${hex(el.color)};border-radius:${el.cornerRadius}px;border:${el.borderWidth}px solid ${hex(colour)}"></div>`;
        }
        if (el.type === 'image') {
            return `<div style="${box};background:url(${el.base64Image}) center/contain no-repeat"></div>`;
        }
        return `<div class="t" style="${box};font-size:${el.fontsize}px;color:${hex(el.color)}"><span>${esc(resolve(el.text))}</span></div>`;
    });
    return `<div class="b">${parts.join('')}</div>`;
}

// rows of buttons with an optional small title above each row
function page(rows, columns) {
    const width = columns * SIZE + (columns - 1) * GAP;
    const html = rows.map((row) => {
        const title = row.title ? `<div class="h">${esc(row.title)}</div>` : '';
        const cells = row.buttons.map((b) => {
            const [id, scene] = Array.isArray(b) ? b : [b, {}];
            return id ? buttonHtml(id, scene) : '<div class="b gap"></div>';
        });
        return `${title}<div class="r">${cells.join('')}</div>`;
    }).join('');
    return `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#0b0c0e;font-family:Arial,Helvetica,"DejaVu Sans",sans-serif}
#stage{display:inline-block;padding:14px;background:#0b0c0e;width:${width}px}
.r{display:flex;gap:${GAP}px;margin-bottom:${GAP}px}
.h{color:#8a8f98;font-size:11px;letter-spacing:.08em;text-transform:uppercase;margin:6px 2px 6px}
.b{position:relative;width:${SIZE}px;height:${SIZE}px;flex:none}
.b.gap{visibility:hidden}
.b>div{position:absolute;box-sizing:border-box}
.t{display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;line-height:1.1;font-weight:bold}
.t>span{display:inline-block;max-width:none;white-space:pre-line}
</style><div id="stage">${html}</div>
<script>
// like Companion's "allow shrink": make long text fit its box
document.querySelectorAll('.t').forEach(function (t) {
  var s = parseFloat(t.style.fontSize);
  var inner = t.firstElementChild;
  while ((inner.offsetHeight > t.clientHeight - 2 || inner.offsetWidth > t.clientWidth - 4) && s > 6) { s -= 0.5; t.style.fontSize = s + 'px'; }
});
</script>`;
}

const A = (state) => ({ timers: { main: state } });
const B = (state) => ({ timers: { timer2: state } });
const AB = (a, b) => ({ timers: { main: a, timer2: b } });

const IMAGES = [
    {
        file: 'screenshot_Companion_Module.png',
        columns: 8,
        rows: [
            { title: 'Timer A (blue)  |  Timer B (violet)', buttons: [
                ['a_toggle'], ['a_start'], ['a_pause'], ['a_reset'],
                ['b_toggle'], ['b_start'], ['b_pause'], ['b_reset'],
            ] },
            { buttons: [
                ['a_sub_min'], ['a_add_min'], ['a_t300'], ['a_t600'],
                ['b_sub_min'], ['b_add_min'], ['b_t300'], ['b_t600'],
            ] },
            { buttons: [
                ['a_mode_countdown'], ['a_mode_countup'], ['a_mode_timeofday'], ['a_mode_logo'],
                ['b_mode_countdown'], ['b_mode_countup'], ['b_mode_timeofday'], ['b_mode_logo'],
            ] },
            { buttons: [
                ['a_hours'], ['a_minutes'], ['a_seconds'], ['a_undo'],
                ['b_hours'], ['b_minutes'], ['b_seconds'], ['b_t900'],
            ] },
        ],
    },
    {
        file: 'screenshot_Companion_states.png',
        columns: 6,
        rows: [
            { title: 'Timer A - stopped / running / warning / danger / expired / switched off', buttons: ['idle', 'running', 'warning', 'danger', 'expired', 'off'].map((s) => ['a_toggle', A(s)]) },
            { title: 'Timer B - same states, violet identity', buttons: ['idle', 'running', 'warning', 'danger', 'expired', 'off'].map((s) => ['b_toggle', B(s)]) },
            { title: 'Timer A - the other buttons follow the same colour', buttons: [['a_start', A('running')], ['a_pause', A('warning')], ['a_reset', A('danger')], ['a_add_min', A('expired')], ['a_t600', A('off')], ['a_undo']] },
        ],
    },
    {
        file: 'screenshot_Companion_messages.png',
        columns: 5,
        rows: [
            { title: 'Show / hide - blue border while the message is on screen', buttons: [['msg_hide_all'], ['msg_toggle_a'], ['msg_toggle_b'], ['msg_toggle_ab', { live: ['both:0'] }]] },
            { title: 'Quick messages - text and destination (A, B, A+B) on the button', buttons: [
                ['msg_slot_1'], ['msg_slot_2', { live: ['main:2', 'timer2:2'] }], ['msg_slot_3'], ['msg_slot_4'], ['msg_slot_5'],
            ] },
            { title: 'A + B - start, pause, reset both timers', buttons: [['both_start'], ['both_pause'], ['both_reset']] },
        ],
    },
    {
        file: 'screenshot_Companion_sync.png',
        columns: 5,
        rows: [
            { title: 'External Sync - following (blue), signal ok', buttons: [['sync_follow', { follow: true }], ['sync_now'], ['sync_start'], ['sync_pause'], ['sync_reset']] },
            { title: 'External Sync - HH : MM : SS : MS', buttons: [['sync_display_hours'], ['sync_display_minutes'], ['sync_display_seconds'], ['sync_display_ms']] },
            { title: 'External Sync - signal lost (red border)', buttons: [['sync_follow', { lost: true }], ['sync_display_hours', { lost: true }], ['sync_display_minutes', { lost: true }], ['sync_display_seconds', { lost: true }], ['sync_display_ms', { lost: true }]] },
        ],
    },
    {
        file: 'screenshot_Companion_agenda.png',
        columns: 4,
        rows: [
            { title: 'Agenda - start, next, stop, time left and session', buttons: [['agenda_start'], ['agenda_next'], ['agenda_stop'], ['agenda_display']] },
            { title: 'Timer A - status indicators', buttons: [['a_bar_on'], ['a_bar_off'], ['a_semaforo_on'], ['a_semaforo_off']] },
            { title: 'Timer A / Timer B - mode AGENDA and 15 min', buttons: [['a_mode_agenda'], ['b_t900'], ['b_t1800'], ['b_t3600']] },
        ],
    },
];

(async () => {
    const { chromium } = require('playwright');
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const context = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 900, height: 700 } });
    const tab = await context.newPage();
    for (const image of IMAGES) {
        await tab.setContent(page(image.rows, image.columns));
        const target = path.join(OUT, image.file);
        await tab.locator('#stage').screenshot({ path: target });
        console.log('wrote', target);
    }
    await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
