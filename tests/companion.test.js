const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const MODULE_DIR = path.join(__dirname, '..', 'companion', 'smart-timer-pro');
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(MODULE_DIR, ...p), 'utf8'));

// --- packaging (Task 2) ---

test('the manifest is a connection module for node22', () => {
    const m = readJson('companion', 'manifest.json');
    assert.strictEqual(m.type, 'connection');
    assert.strictEqual(m.runtime.type, 'node22');
    assert.strictEqual(m.runtime.entrypoint, '../main.js');
    assert.strictEqual(m.id, 'smart-timer-pro');
    assert.ok(m.legacyIds.includes('smartcountdowntimer-pro'));
    assert.strictEqual(m.name, 'Smart Timer Pro');
    assert.strictEqual(m.products[0], 'Smart Timer Pro');
});

test('the module package needs the 2.x base and the build tools', () => {
    const p = readJson('package.json');
    assert.ok(p.dependencies['@companion-module/base'].startsWith('~2.2'));
    assert.ok(p.devDependencies['@companion-module/tools']);
    assert.strictEqual(p.scripts.build, 'node scripts/package.js');
});

test('the help file sits where the packager copies it', () => {
    assert.ok(fs.existsSync(path.join(MODULE_DIR, 'companion', 'HELP.md')));
    assert.ok(!fs.existsSync(path.join(MODULE_DIR, 'HELP.md')));
});

// --- colours, status, variables and the HTTP client (Task 3) ---

const lib = (name) => require(path.join(MODULE_DIR, 'lib', name));

const V400_PAYLOAD = {
    time: '10:00', running: false, msg_active: false, raw_seconds: 600, over_time: '', mode: 'countdown',
    alertLevel: 'normal', messages: ['Wrap Up Now', 'Q&A Starting'],
    agendaActive: false, agendaName: '', agendaTimeLeft: 0, agendaTotal: 0,
    syncTime: 0, syncTimeMs: 0, syncConnected: false, syncRunning: false, syncFollowing: false, syncSource: 'SYNC',
};

const V410_PAYLOAD = {
    ...V400_PAYLOAD,
    messages: ['Wrap Up Now', 'Q&A Starting', 'Speak Up'],
    messageTargets: ['main', 'both', 'timer2'],
    main: { enabled: true, name: 'Keynote', message: 'Hello A', showMessage: true },
    timer2: {
        enabled: true, name: '', message: 'Hello B', showMessage: false, mode: 'countdown', running: true,
        alertLevel: 'warning', raw_seconds: 45, time: '00:45', over_time: '',
    },
    syncEnabled: true, syncTimeMs: 3723450, syncConnected: true, syncFollowing: true, syncSource: 'RESOLUME',
    agendaActive: true, agendaName: 'Opening', agendaTimeLeft: 125, agendaTotal: 300,
};

const tState = (over) => ({
    name: '', enabled: true, mode: 'countdown', running: false, raw: 600, time: '10:00', overTime: '',
    alertLevel: 'normal', message: '', showMessage: false, ...over,
});

test('timerState maps the alert level and the running flag', () => {
    const { timerState } = lib('status');
    assert.strictEqual(timerState(null), 'off');
    assert.strictEqual(timerState(tState({ enabled: false })), 'off');
    assert.strictEqual(timerState(tState({ running: true })), 'normal');
    assert.strictEqual(timerState(tState({ running: true, alertLevel: 'warning' })), 'warning');
    assert.strictEqual(timerState(tState({ running: true, alertLevel: 'danger' })), 'danger');
    assert.strictEqual(timerState(tState({ running: true, alertLevel: 'expired' })), 'expired');
    assert.strictEqual(timerState(tState({ running: false, alertLevel: 'expired' })), 'expired');
    assert.strictEqual(timerState(tState({ running: false })), 'idle');
});

test('normalizeStatus reads a v4.1 payload', () => {
    const { normalizeStatus } = lib('status');
    const s = normalizeStatus(V410_PAYLOAD);
    assert.strictEqual(s.main.name, 'Keynote');
    assert.strictEqual(s.main.showMessage, true);
    assert.strictEqual(s.main.message, 'Hello A');
    assert.strictEqual(s.timer2.raw, 45);
    assert.strictEqual(s.timer2.time, '00:45');
    assert.strictEqual(s.timer2.running, true);
    assert.strictEqual(s.timer2.alertLevel, 'warning');
    assert.deepStrictEqual(s.messages, [
        { text: 'Wrap Up Now', target: 'main' }, { text: 'Q&A Starting', target: 'both' }, { text: 'Speak Up', target: 'timer2' },
    ]);
    assert.strictEqual(s.sync.ms, 3723450);
    assert.strictEqual(s.sync.following, true);
    assert.strictEqual(s.agenda.name, 'Opening');
});

test('normalizeStatus survives a v4.0.0 payload', () => {
    const { normalizeStatus, timerState } = lib('status');
    const s = normalizeStatus(V400_PAYLOAD);
    assert.strictEqual(s.timer2, null);
    assert.strictEqual(s.main.enabled, true);
    assert.strictEqual(s.main.name, '');
    assert.strictEqual(s.main.raw, 600);
    assert.strictEqual(timerState(s.timer2), 'off');
    assert.ok(s.messages.every((m) => m.target === 'main'));
    assert.strictEqual(s.sync.enabled, true);
});

test('normalizeStatus survives null and an empty object', () => {
    const { normalizeStatus } = lib('status');
    for (const input of [null, undefined, {}, 'nonsense']) {
        const s = normalizeStatus(input);
        assert.strictEqual(s.timer2, null);
        assert.deepStrictEqual(s.messages, []);
        assert.strictEqual(s.main.raw, 0);
        assert.strictEqual(s.sync.ms, 0);
    }
});

test('clockParts pads and signs', () => {
    const { clockParts } = lib('status');
    assert.deepStrictEqual(clockParts(3725), { sign: '', hours: '01', minutes: '02', seconds: '05' });
    assert.deepStrictEqual(clockParts(-5), { sign: '-', hours: '00', minutes: '00', seconds: '05' });
    assert.deepStrictEqual(clockParts(0), { sign: '', hours: '00', minutes: '00', seconds: '00' });
});

test('targetLetter names the destination of a message', () => {
    const { targetLetter } = lib('status');
    assert.strictEqual(targetLetter('main'), 'A');
    assert.strictEqual(targetLetter('timer2'), 'B');
    assert.strictEqual(targetLetter('both'), 'A+B');
    assert.strictEqual(targetLetter(''), '');
    assert.strictEqual(targetLetter(undefined), '');
});

test('the colours are the ones of the design', () => {
    const { COLORS, TIMER_COLOR } = lib('colors');
    assert.deepStrictEqual(COLORS, {
        A: 0x6FA5F2, B: 0xB79BF0, SYNC: 0x5FCFC4, FRAME: 0x15181C, WHITE: 0xFFFFFF, RUNNING: 0x5AD39A,
        WARNING: 0xF2C063, DANGER: 0xF28B3C, EXPIRED: 0xFF6B63, MESSAGE: 0x5E9BEF, OFF: 0x6E6A64,
    });
    assert.deepStrictEqual(TIMER_COLOR, { main: COLORS.A, timer2: COLORS.B, sync: COLORS.SYNC });
});

const V400_VARIABLE_IDS = [
    'time', 'raw_seconds', 'over_time', 'mode', 'hours', 'minutes', 'seconds', 'sign',
    'agenda_name', 'agenda_time', 'agenda_total',
    'sync_time', 'sync_hours', 'sync_minutes', 'sync_seconds', 'sync_ms', 'sync_source', 'sync_connected',
    ...Array.from({ length: 10 }, (_, i) => 'msg_' + (i + 1)),
];

test('variableValues keeps every v4.0.0 variable id', () => {
    const { variableValues } = lib('variables');
    const { normalizeStatus } = lib('status');
    const v = variableValues(normalizeStatus(V400_PAYLOAD));
    V400_VARIABLE_IDS.forEach((id) => assert.ok(id in v, 'missing ' + id));
    assert.strictEqual(v.time, '10:00');
    assert.strictEqual(v.raw_seconds, 600);
    assert.strictEqual(v.sign, '');
    assert.strictEqual(v.minutes, '10');
    assert.strictEqual(v.agenda_time, '00:00');
    assert.strictEqual(v.sync_time, '00:00:00');
    assert.strictEqual(v.sync_connected, 'false');
    assert.strictEqual(v.msg_1, 'Wrap Up Now');
    assert.strictEqual(v.msg_3, '(Empty Slot)');
});

test('variableValues formats the sync clock like v4.0.0', () => {
    const { variableValues } = lib('variables');
    const { normalizeStatus } = lib('status');
    const v = variableValues(normalizeStatus(V410_PAYLOAD));
    assert.strictEqual(v.sync_time, '01:02:03');
    assert.strictEqual(v.sync_hours, '01');
    assert.strictEqual(v.sync_ms, '45');
    assert.strictEqual(v.sync_source, 'RESOLUME');
    assert.strictEqual(v.sync_connected, 'true');
    assert.strictEqual(v.agenda_name, 'Opening');
    assert.strictEqual(v.agenda_time, '02:05');
    assert.strictEqual(v.agenda_total, '05:00');
});

test('variableValues fills the second timer and the destinations', () => {
    const { variableValues } = lib('variables');
    const { normalizeStatus } = lib('status');
    const v = variableValues(normalizeStatus(V410_PAYLOAD));
    assert.strictEqual(v.t2_time, '00:45');
    assert.strictEqual(v.t2_raw_seconds, 45);
    assert.strictEqual(v.t2_state, 'warning');
    assert.strictEqual(v.t2_enabled, 'true');
    assert.strictEqual(v.t2_name, 'Second');
    assert.strictEqual(v.main_name, 'Keynote');
    assert.strictEqual(v.main_state, 'idle');
    assert.strictEqual(v.msg_main, 'Hello A');
    assert.strictEqual(v.msg_t2, 'Hello B');
    assert.strictEqual(v.msg_1_target, 'A');
    assert.strictEqual(v.msg_2_target, 'A+B');
    assert.strictEqual(v.msg_3_target, 'B');
});

test('an empty message slot shows no destination', () => {
    const { variableValues } = lib('variables');
    const { normalizeStatus } = lib('status');
    const v = variableValues(normalizeStatus(V410_PAYLOAD));
    assert.strictEqual(v.msg_4, '(Empty Slot)');
    assert.strictEqual(v.msg_4_target, '');
    assert.strictEqual(v.msg_10_target, '');
});

test('a missing second timer reads as off', () => {
    const { variableValues } = lib('variables');
    const { normalizeStatus } = lib('status');
    const v = variableValues(normalizeStatus(V400_PAYLOAD));
    assert.strictEqual(v.t2_state, 'off');
    assert.strictEqual(v.t2_enabled, 'false');
    assert.strictEqual(v.t2_time, '00:00');
    assert.strictEqual(v.main_name, 'Main');
});

test('variableDefinitions has an entry for every value variableValues returns', () => {
    const { variableDefinitions, variableValues } = lib('variables');
    const { normalizeStatus } = lib('status');
    const defs = variableDefinitions();
    Object.keys(variableValues(normalizeStatus(V410_PAYLOAD))).forEach((id) => {
        assert.ok(defs[id] && typeof defs[id].name === 'string' && defs[id].name, 'no definition for ' + id);
    });
    Object.keys(defs).forEach((id) => assert.ok(id in variableValues(normalizeStatus(null)), 'no value for ' + id));
});

function fakeFetch(responder) {
    const calls = [];
    const fn = async (url) => { calls.push(url); return responder(url); };
    fn.calls = calls;
    return fn;
}
const okResponse = (body) => ({ ok: true, status: 200, json: async () => body });

test('client appends the PIN to commands and not to the status poll', async () => {
    const { createClient } = lib('client');
    const f = fakeFetch(() => okResponse(V400_PAYLOAD));
    const client = createClient({ getConfig: () => ({ host: '10.0.0.5', port: '3000', pin: '1 2' }), fetchImpl: f });
    await client.getStatus();
    await client.send('reset?sec=60');
    await client.send('start');
    assert.deepStrictEqual(f.calls, [
        'http://10.0.0.5:3000/api/companion',
        'http://10.0.0.5:3000/api/reset?sec=60&pin=1%202',
        'http://10.0.0.5:3000/api/start?pin=1%202',
    ]);
});

test('client sends no PIN when none is set and defaults the port', async () => {
    const { createClient } = lib('client');
    const f = fakeFetch(() => okResponse({}));
    const client = createClient({ getConfig: () => ({ host: 'h', port: '', pin: '' }), fetchImpl: f });
    await client.send('start');
    assert.deepStrictEqual(f.calls, ['http://h:3000/api/start']);
});

test('client reads the config on every call', async () => {
    const { createClient } = lib('client');
    const f = fakeFetch(() => okResponse({}));
    let cfg = { host: 'a', port: '3000', pin: '' };
    const client = createClient({ getConfig: () => cfg, fetchImpl: f });
    await client.send('start');
    cfg = { host: 'b', port: '4000', pin: 'x' };
    await client.send('start');
    assert.deepStrictEqual(f.calls, ['http://a:3000/api/start', 'http://b:4000/api/start?pin=x']);
});

test('client reports a wrong PIN as auth', async () => {
    const { createClient } = lib('client');
    const f = fakeFetch(() => ({ ok: false, status: 401, json: async () => ({}) }));
    const client = createClient({ getConfig: () => ({ host: 'h', port: '3000', pin: 'bad' }), fetchImpl: f });
    assert.deepStrictEqual(await client.send('start'), { ok: false, reason: 'auth', status: 401 });
});

test('client reports a network error as down and a missing host as noconfig', async () => {
    const { createClient } = lib('client');
    const boom = async () => { throw new Error('ECONNREFUSED'); };
    const down = createClient({ getConfig: () => ({ host: 'h', port: '3000', pin: '' }), fetchImpl: boom });
    assert.deepStrictEqual(await down.getStatus(), { ok: false, reason: 'down' });
    assert.deepStrictEqual(await down.send('start'), { ok: false, reason: 'down' });
    const f = fakeFetch(() => okResponse({}));
    const none = createClient({ getConfig: () => ({ host: '', port: '3000', pin: '' }), fetchImpl: f });
    assert.deepStrictEqual(await none.getStatus(), { ok: false, reason: 'noconfig' });
    assert.deepStrictEqual(await none.send('start'), { ok: false, reason: 'noconfig' });
    assert.strictEqual(f.calls.length, 0);
});

test('client returns the data of a good status poll and flags other HTTP errors', async () => {
    const { createClient } = lib('client');
    const good = createClient({ getConfig: () => ({ host: 'h', port: '3000', pin: '' }), fetchImpl: fakeFetch(() => okResponse({ time: '1' })) });
    assert.deepStrictEqual(await good.getStatus(), { ok: true, data: { time: '1' } });
    const bad = createClient({ getConfig: () => ({ host: 'h', port: '3000', pin: '' }), fetchImpl: fakeFetch(() => ({ ok: false, status: 500 })) });
    assert.deepStrictEqual(await bad.getStatus(), { ok: false, reason: 'http', status: 500 });
});

// --- commands and actions (Task 4) ---

const statusWith = (over = {}) => {
    const { normalizeStatus } = lib('status');
    const t2 = { ...V410_PAYLOAD.timer2, ...(over.timer2 || {}) };
    return normalizeStatus({
        ...V410_PAYLOAD,
        running: false,
        ...over,
        timer2: over.timer2 === null ? undefined : t2,
    });
};
const cmds = (actionId, options, status) => lib('commands').commandsFor(actionId, options, status || statusWith({ timer2: { running: false } }));

test('commandsFor routes every timer-aware action to the right endpoints', () => {
    const table = [
        ['start', {}, ['start'], ['timer2/start'], ['start', 'timer2/start']],
        ['pause', {}, ['pause'], ['timer2/pause'], ['pause', 'timer2/pause']],
        ['reset', { sec: 600 }, ['reset?sec=600'], ['timer2/reset?sec=600'], ['reset?sec=600', 'timer2/reset?sec=600']],
        ['reset_last', {}, ['reset'], ['timer2/reset'], ['reset', 'timer2/reset']],
        ['add', { sec: -60 }, ['add?sec=-60'], ['timer2/add?sec=-60'], ['add?sec=-60', 'timer2/add?sec=-60']],
        ['set_mode', { mode: 'logo' }, ['mode?set=logo'], ['timer2/mode?set=logo'], ['mode?set=logo', 'timer2/mode?set=logo']],
        ['toggle_msg', {}, ['message/toggle'], ['message/toggle?target=timer2'], ['message/toggle?target=both']],
        ['hide_msg', {}, ['message/hide?target=main'], ['message/hide?target=timer2'], ['message/hide?target=both']],
    ];
    for (const [id, opts, main, t2, both] of table) {
        assert.deepStrictEqual(cmds(id, { ...opts, timer: 'main' }), main, id + ' main');
        assert.deepStrictEqual(cmds(id, { ...opts, timer: 'timer2' }), t2, id + ' timer2');
        assert.deepStrictEqual(cmds(id, { ...opts, timer: 'both' }), both, id + ' both');
    }
});

test('an action without a timer option acts on the Main Timer', () => {
    assert.deepStrictEqual(cmds('start', {}), ['start']);
    assert.deepStrictEqual(cmds('reset', { sec: 60 }), ['reset?sec=60']);
});

test('toggle_playback on both with one timer running pauses both', () => {
    const s = statusWith({ running: false, timer2: { running: true } });
    assert.deepStrictEqual(cmds('toggle_playback', { timer: 'both' }, s), ['pause', 'timer2/pause']);
    const s2 = statusWith({ running: true, timer2: { running: false } });
    assert.deepStrictEqual(cmds('toggle_playback', { timer: 'both' }, s2), ['pause', 'timer2/pause']);
});

test('toggle_playback on both with both idle starts both', () => {
    const s = statusWith({ running: false, timer2: { running: false } });
    assert.deepStrictEqual(cmds('toggle_playback', { timer: 'both' }, s), ['start', 'timer2/start']);
});

test('toggle_playback on the second timer follows its running flag', () => {
    assert.deepStrictEqual(cmds('toggle_playback', { timer: 'timer2' }, statusWith({ timer2: { running: true } })), ['timer2/pause']);
    assert.deepStrictEqual(cmds('toggle_playback', { timer: 'timer2' }, statusWith({ timer2: { running: false } })), ['timer2/start']);
    assert.deepStrictEqual(cmds('toggle_playback', { timer: 'main' }), ['toggle_playback']);
});

test('toggle_playback on both with no second timer in the status still works', () => {
    const s = statusWith({ timer2: null });
    assert.deepStrictEqual(cmds('toggle_playback', { timer: 'both' }, s), ['start', 'timer2/start']);
});

test('set_mode agenda only changes the main timer', () => {
    assert.deepStrictEqual(cmds('set_mode', { mode: 'agenda', timer: 'both' }), ['mode?set=agenda']);
    assert.deepStrictEqual(cmds('set_mode', { mode: 'agenda', timer: 'main' }), ['mode?set=agenda']);
    assert.deepStrictEqual(cmds('set_mode', { mode: 'agenda', timer: 'timer2' }), []);
});

test('trigger_msg uses the saved destination unless one is chosen', () => {
    assert.deepStrictEqual(cmds('trigger_msg', { slot: 1, destination: 'saved' }), ['message/trigger?index=0']);
    assert.deepStrictEqual(cmds('trigger_msg', { slot: 2 }), ['message/trigger?index=1']);
    assert.deepStrictEqual(cmds('trigger_msg', { slot: 1, destination: 'both' }), ['message/trigger?index=0&target=both']);
    assert.deepStrictEqual(cmds('trigger_msg', { slot: 3, destination: 'timer2' }), ['message/trigger?index=2&target=timer2']);
});

test('trigger_msg on an empty slot sends nothing', () => {
    assert.deepStrictEqual(cmds('trigger_msg', { slot: 4, destination: 'saved' }), []);
    assert.deepStrictEqual(cmds('trigger_msg', { slot: 5, destination: 'both' }), []);
});

test('commandsFor keeps the v4.0.0 commands', () => {
    assert.deepStrictEqual(cmds('set_indicator', { type: 'semaforo', action: 'on' }), ['indicator?type=semaforo&action=on']);
    assert.deepStrictEqual(cmds('agenda_start', { index: 2 }), ['agenda/start?index=2']);
    assert.deepStrictEqual(cmds('agenda_start', {}), ['agenda/start']);
    assert.deepStrictEqual(cmds('agenda_start', { index: '' }), ['agenda/start']);
    assert.deepStrictEqual(cmds('agenda_next', {}), ['agenda/next']);
    assert.deepStrictEqual(cmds('agenda_stop', {}), ['agenda/stop']);
    assert.deepStrictEqual(cmds('sync_start', {}), ['sync/start']);
    assert.deepStrictEqual(cmds('sync_pause', {}), ['sync/pause']);
    assert.deepStrictEqual(cmds('sync_reset', {}), ['sync/reset']);
    assert.deepStrictEqual(cmds('sync_follow', { mode: 'toggle' }), ['sync/follow?mode=toggle']);
    assert.deepStrictEqual(cmds('sync_now', {}), ['sync/now']);
    assert.deepStrictEqual(cmds('undo', {}), ['undo']);
    assert.deepStrictEqual(cmds('nonsense', {}), []);
});

const V400_ACTION_OPTION_IDS = {
    toggle_playback: [], start: [], pause: [], toggle_msg: [], hide_msg: [], trigger_msg: ['slot'], reset: ['sec'],
    reset_last: [], add: ['sec'], set_mode: ['mode'], set_indicator: ['type', 'action'], agenda_start: ['index'],
    agenda_next: [], agenda_stop: [], sync_start: [], sync_pause: [], sync_reset: [], sync_follow: ['mode'], sync_now: [],
};

test('buildActions keeps every v4.0.0 action id and option id', () => {
    const actions = lib('actions').buildActions({ send: async () => {}, getStatus: () => statusWith() });
    for (const [id, optionIds] of Object.entries(V400_ACTION_OPTION_IDS)) {
        assert.ok(actions[id], 'missing action ' + id);
        const ids = actions[id].options.map((o) => o.id);
        optionIds.forEach((o) => assert.ok(ids.includes(o), id + ' lost option ' + o));
    }
    assert.ok(actions.undo);
});

const TIMER_ACTIONS = ['toggle_playback', 'start', 'pause', 'reset', 'reset_last', 'add', 'set_mode', 'toggle_msg', 'hide_msg'];

test('every timer option defaults to main and offers both timers', () => {
    const actions = lib('actions').buildActions({ send: async () => {}, getStatus: () => statusWith() });
    for (const id of TIMER_ACTIONS) {
        const opt = actions[id].options.find((o) => o.id === 'timer');
        assert.ok(opt, id + ' has no timer option');
        assert.strictEqual(opt.default, 'main');
        assert.deepStrictEqual(opt.choices.map((c) => c.id), ['main', 'timer2', 'both']);
    }
    const dest = actions.trigger_msg.options.find((o) => o.id === 'destination');
    assert.strictEqual(dest.default, 'saved');
    assert.deepStrictEqual(dest.choices.map((c) => c.id), ['saved', 'main', 'timer2', 'both']);
    assert.ok(actions.set_mode.options.find((o) => o.id === 'mode').choices.some((c) => c.id === 'agenda'));
});

test('every number option carries the min and max the 2.x API asks for', () => {
    const actions = lib('actions').buildActions({ send: async () => {}, getStatus: () => statusWith() });
    for (const [id, a] of Object.entries(actions)) {
        a.options.filter((o) => o.type === 'number').forEach((o) => {
            assert.strictEqual(typeof o.min, 'number', id + '.' + o.id + ' min');
            assert.strictEqual(typeof o.max, 'number', id + '.' + o.id + ' max');
            assert.strictEqual(typeof o.default, 'number', id + '.' + o.id + ' default');
        });
    }
});

test('an action callback sends the paths in order', async () => {
    const sent = [];
    const actions = lib('actions').buildActions({ send: async (p) => { sent.push(p); return { ok: true }; }, getStatus: () => statusWith({ running: false, timer2: { running: false } }) });
    await actions.start.callback({ options: { timer: 'both' } });
    await actions.trigger_msg.callback({ options: { slot: 4, destination: 'saved' } });
    await actions.reset.callback({ options: { sec: 90, timer: 'timer2' } });
    assert.deepStrictEqual(sent, ['start', 'timer2/start', 'timer2/reset?sec=90']);
});

// --- feedbacks and the upgrade script (Task 5) ---

const feedbacksFor = (status) => lib('feedbacks').buildFeedbacks({ getStatus: () => status });
const fb = (status, id, options = {}) => feedbacksFor(status)[id].callback({ options });
const withTimers = (main = {}, timer2 = {}) => statusWith({ ...main, timer2 });

test('timer_running is true only while a normal timer runs', () => {
    const s = withTimers({ running: true, alertLevel: 'normal' }, { running: true, alertLevel: 'warning' });
    assert.strictEqual(fb(s, 'timer_running', { timer: 'main' }), true);
    assert.strictEqual(fb(s, 'timer_running', { timer: 'timer2' }), false);
    const idle = withTimers({ running: false }, { running: false });
    assert.strictEqual(fb(idle, 'timer_running', { timer: 'main' }), false);
});

test('warning, danger and expired feedbacks follow the alert level', () => {
    for (const level of ['warning', 'danger', 'expired']) {
        const s = withTimers({ running: true, alertLevel: 'normal' }, { running: true, alertLevel: level });
        for (const other of ['warning', 'danger', 'expired']) {
            assert.strictEqual(fb(s, 'timer_' + other, { timer: 'timer2' }), other === level, `${level} vs timer_${other}`);
            assert.strictEqual(fb(s, 'timer_' + other, { timer: 'main' }), false);
        }
    }
});

test('timer_disabled is true for a switched-off or missing timer', () => {
    const missing = statusWith({ timer2: null });
    assert.strictEqual(fb(missing, 'timer_disabled', { timer: 'timer2' }), true);
    assert.strictEqual(fb(missing, 'timer_disabled', { timer: 'main' }), false);
    const off = withTimers({}, { enabled: false });
    assert.strictEqual(fb(off, 'timer_disabled', { timer: 'timer2' }), true);
});

test('message_live without a slot is true when the timer shows a message', () => {
    const s = withTimers({}, { showMessage: false });
    // V410 main shows a message, the second timer does not
    assert.strictEqual(fb(s, 'message_live', { timer: 'main', slot: 0 }), true);
    assert.strictEqual(fb(s, 'message_live', { timer: 'timer2', slot: 0 }), false);
    assert.strictEqual(fb(s, 'message_live', { timer: 'both', slot: 0 }), false);
});

test('message_live with a slot matches the text of that quick message', () => {
    const s = withTimers({}, {});
    // main shows "Hello A"; quick message 1 is "Wrap Up Now"
    assert.strictEqual(fb(s, 'message_live', { timer: 'main', slot: 1 }), false);
    const live = statusWith({ main: { ...V410_PAYLOAD.main, message: 'Q&A Starting', showMessage: true }, timer2: {} });
    assert.strictEqual(fb(live, 'message_live', { timer: 'main', slot: 2 }), true);
    assert.strictEqual(fb(live, 'message_live', { timer: 'main', slot: 1 }), false);
    assert.strictEqual(fb(live, 'message_live', { timer: 'main', slot: 5 }), false);
});

test('message_live on both needs both timers', () => {
    const both = statusWith({ main: { ...V410_PAYLOAD.main, message: 'Q&A Starting', showMessage: true }, timer2: { message: 'Q&A Starting', showMessage: true } });
    assert.strictEqual(fb(both, 'message_live', { timer: 'both', slot: 2 }), true);
    assert.strictEqual(fb(both, 'message_live', { timer: 'both', slot: 0 }), true);
    const one = statusWith({ main: { ...V410_PAYLOAD.main, message: 'Q&A Starting', showMessage: true }, timer2: { message: 'Q&A Starting', showMessage: false } });
    assert.strictEqual(fb(one, 'message_live', { timer: 'both', slot: 2 }), false);
});

test('the v4.0.0 feedbacks keep their meaning', () => {
    const s = withTimers({}, {});
    assert.strictEqual(fb(s, 'msg_state', {}), true);
    assert.strictEqual(fb(s, 'msg_state', { timer: 'timer2' }), false);
    assert.strictEqual(fb(s, 'sync_follow_state', {}), true);
    assert.strictEqual(fb(s, 'sync_connected_state', {}), false); // connected: nothing to flag
    const lost = statusWith({ syncConnected: false, timer2: {} });
    assert.strictEqual(fb(lost, 'sync_connected_state', {}), true);
});

test('the legacy timer_state colours the timer and declares what it changes', () => {
    const feedbacks = (s) => feedbacksFor(s).timer_state;
    assert.deepStrictEqual(feedbacks(statusWith()).affectedProperties, ['bgcolor', 'color']);
    const running = statusWith({ running: true, raw_seconds: 600, alertLevel: 'normal', timer2: {} });
    assert.strictEqual(feedbacks(running).callback({ options: { timer: 'main' } }).bgcolor, 0x10b981);
    const near = statusWith({ running: true, raw_seconds: 100, timer2: {} });
    assert.strictEqual(feedbacks(near).callback({ options: { timer: 'main' } }).bgcolor, 0xf59e0b);
    const done = statusWith({ running: true, raw_seconds: 0, timer2: {} });
    assert.strictEqual(feedbacks(done).callback({ options: { timer: 'main' } }).bgcolor, 0xef4444);
    const paused = statusWith({ running: false, raw_seconds: 100, timer2: {} });
    assert.deepStrictEqual(feedbacks(paused).callback({ options: { timer: 'main' } }), {});
});

test('every timer feedback offers the timer option with Main as default', () => {
    const f = feedbacksFor(statusWith());
    for (const id of ['timer_running', 'timer_warning', 'timer_danger', 'timer_expired', 'timer_disabled', 'timer_state', 'msg_state']) {
        const opt = f[id].options.find((o) => o.id === 'timer');
        assert.ok(opt, id + ' has no timer option');
        assert.strictEqual(opt.default, 'main');
    }
    assert.deepStrictEqual(f.message_live.options.find((o) => o.id === 'timer').choices.map((c) => c.id), ['main', 'timer2', 'both']);
});

const migration = (actionId, options) => ({ id: 'a1', controlId: 'c1', actionId, options });
const runUpgrade = (actions, feedbacks = []) => lib('upgrades').UpgradeScripts[0]({ currentConfig: {} }, { config: null, secrets: null, actions, feedbacks });

test('the upgrade script gives old actions the Main Timer', () => {
    const r = runUpgrade([migration('start', {}), migration('reset', { sec: { isExpression: false, value: 300 } })]);
    assert.deepStrictEqual(r.updatedActions[0].options.timer, { isExpression: false, value: 'main' });
    assert.deepStrictEqual(r.updatedActions[1].options.timer, { isExpression: false, value: 'main' });
    assert.deepStrictEqual(r.updatedActions[1].options.sec, { isExpression: false, value: 300 });
    assert.strictEqual(r.updatedConfig, null);
});

test('the upgrade script keeps a v4.0.0 Hide Message clearing every timer', () => {
    const r = runUpgrade([migration('hide_msg', {})]);
    assert.deepStrictEqual(r.updatedActions[0].options.timer, { isExpression: false, value: 'both' });
});

test('the upgrade script gives old trigger_msg actions the saved destination', () => {
    const r = runUpgrade([migration('trigger_msg', { slot: { isExpression: false, value: 2 } })]);
    assert.deepStrictEqual(r.updatedActions[0].options.destination, { isExpression: false, value: 'saved' });
    assert.strictEqual(r.updatedActions[0].options.timer, undefined);
});

test('the upgrade script gives old feedbacks the Main Timer', () => {
    const r = runUpgrade([], [{ id: 'f1', controlId: 'c1', feedbackId: 'timer_state', options: {} }, { id: 'f2', controlId: 'c1', feedbackId: 'msg_state', options: {} }, { id: 'f3', controlId: 'c1', feedbackId: 'sync_follow_state', options: {} }]);
    assert.deepStrictEqual(r.updatedFeedbacks[0].options.timer, { isExpression: false, value: 'main' });
    assert.deepStrictEqual(r.updatedFeedbacks[1].options.timer, { isExpression: false, value: 'main' });
    assert.strictEqual(r.updatedFeedbacks[2].options.timer, undefined);
});

test('the upgrade script leaves other actions and already-upgraded ones alone', () => {
    const done = migration('start', { timer: { isExpression: false, value: 'timer2' } });
    const other = migration('sync_start', {});
    const r = runUpgrade([done, other]);
    assert.deepStrictEqual(r.updatedActions[0].options.timer, { isExpression: false, value: 'timer2' });
    assert.deepStrictEqual(r.updatedActions[1].options, {});
});

test('the upgrade script handles empty lists', () => {
    const r = runUpgrade([], []);
    assert.deepStrictEqual(r.updatedActions, []);
    assert.deepStrictEqual(r.updatedFeedbacks, []);
});

// --- layered presets (Task 6) ---

const ICON_DATA = (() => { try { return require(path.join(MODULE_DIR, 'icons.js')); } catch (e) { return {}; } })();
const presetBundle = () => lib('presets').buildPresets();
const allActions = () => lib('actions').buildActions({ send: async () => {}, getStatus: () => statusWith() });
const allFeedbacks = () => lib('feedbacks').buildFeedbacks({ getStatus: () => statusWith() });
const groupsOf = (structure) => structure.flatMap((section) => section.definitions);
const listedIds = (structure) => groupsOf(structure).flatMap((g) => g.presets);
const entries = (presets) => Object.entries(presets);
const stepActions = (preset) => preset.steps.flatMap((st) => st.down);
const elementOf = (preset, id) => preset.elements.find((e) => e.id === id);

test('every preset step names an existing action and only its option ids', () => {
    const actions = allActions();
    const { presets } = presetBundle();
    assert.ok(entries(presets).length > 60);
    for (const [id, p] of entries(presets)) {
        for (const a of stepActions(p)) {
            assert.ok(actions[a.actionId], `${id}: unknown action ${a.actionId}`);
            const known = actions[a.actionId].options.map((o) => o.id);
            Object.keys(a.options).forEach((k) => assert.ok(known.includes(k), `${id}: ${a.actionId} has no option ${k}`));
        }
    }
});

test('every preset feedback names an existing feedback and only its option ids', () => {
    const feedbacks = allFeedbacks();
    const { presets } = presetBundle();
    for (const [id, p] of entries(presets)) {
        for (const f of p.feedbacks) {
            assert.ok(feedbacks[f.feedbackId], `${id}: unknown feedback ${f.feedbackId}`);
            const known = feedbacks[f.feedbackId].options.map((o) => o.id);
            Object.keys(f.options).forEach((k) => assert.ok(known.includes(k), `${id}: ${f.feedbackId} has no option ${k}`));
        }
    }
});

test('every state override targets the frame border colour', () => {
    const { presets } = presetBundle();
    for (const [id, p] of entries(presets)) {
        for (const f of p.feedbacks) {
            assert.ok(f.styleOverrides.length > 0, id + ' feedback without an override');
            f.styleOverrides.forEach((o) => {
                assert.strictEqual(o.elementId, 'frame', id);
                assert.strictEqual(o.elementProperty, 'borderColor', id);
                assert.strictEqual(typeof o.override, 'number', id);
            });
        }
    }
});

test('the state feedbacks come in priority order', () => {
    const order = ['timer_running', 'timer_warning', 'timer_danger', 'timer_expired', 'timer_disabled'];
    const { presets } = presetBundle();
    let checked = 0;
    for (const [id, p] of entries(presets)) {
        const idx = p.feedbacks.map((f) => order.indexOf(f.feedbackId)).filter((i) => i >= 0);
        if (!idx.length) continue;
        checked++;
        assert.deepStrictEqual(idx, [0, 1, 2, 3, 4], id + ' misses a state or has them out of order');
    }
    assert.ok(checked >= 40, 'only ' + checked + ' presets carry the state ladder');
});

test('the state colours are the ones of the design', () => {
    const { COLORS } = lib('colors');
    const { presets } = presetBundle();
    const p = presets.a_toggle;
    const colourOf = (id) => p.feedbacks.find((f) => f.feedbackId === id).styleOverrides[0].override;
    assert.strictEqual(colourOf('timer_running'), COLORS.RUNNING);
    assert.strictEqual(colourOf('timer_warning'), COLORS.WARNING);
    assert.strictEqual(colourOf('timer_danger'), COLORS.DANGER);
    assert.strictEqual(colourOf('timer_expired'), COLORS.EXPIRED);
    assert.strictEqual(colourOf('timer_disabled'), COLORS.OFF);
    assert.strictEqual(p.feedbacks.find((f) => f.feedbackId === 'timer_running').options.timer, 'main');
    assert.strictEqual(presets.b_toggle.feedbacks.find((f) => f.feedbackId === 'timer_running').options.timer, 'timer2');
});

test('every layered preset has a frame and a label, and every one with an action an icon', () => {
    const { presets } = presetBundle();
    for (const [id, p] of entries(presets)) {
        assert.strictEqual(p.type, 'layered', id);
        assert.ok(p.name, id + ' has no name');
        assert.ok(elementOf(p, 'frame'), id + ' has no frame');
        assert.ok(elementOf(p, 'label'), id + ' has no label');
        if (stepActions(p).length) assert.ok(elementOf(p, 'icon'), id + ' has an action but no icon');
    }
});

test('the resting border is the identity colour of its timer', () => {
    const { COLORS } = lib('colors');
    const { presets } = presetBundle();
    for (const [id, p] of entries(presets)) {
        const border = elementOf(p, 'frame').borderColor;
        if (id.startsWith('a_')) assert.strictEqual(border, COLORS.A, id);
        if (id.startsWith('b_')) assert.strictEqual(border, COLORS.B, id);
        if (id.startsWith('sync_')) assert.strictEqual(border, COLORS.SYNC, id);
    }
    const f = elementOf(presets.a_toggle, 'frame');
    assert.strictEqual(f.color, COLORS.FRAME);
    assert.strictEqual(f.type, 'box');
    assert.strictEqual(typeof f.borderWidth, 'number');
    assert.ok(f.borderWidth > 0);
});

test('timer A presets act on the Main Timer and timer B presets on the Second Timer', () => {
    const { presets } = presetBundle();
    for (const [id, p] of entries(presets)) {
        const timers = stepActions(p).map((a) => a.options.timer).filter(Boolean);
        if (id.startsWith('a_')) timers.forEach((t) => assert.strictEqual(t, 'main', id));
        if (id.startsWith('b_')) timers.forEach((t) => assert.strictEqual(t, 'timer2', id));
        if (id.startsWith('both_')) timers.forEach((t) => assert.strictEqual(t, 'both', id));
    }
});

function pngSize(dataUri) {
    const buf = Buffer.from(dataUri.split(',')[1], 'base64');
    assert.strictEqual(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test('every icon exists and is a 96x96 PNG data URI', () => {
    const { presets } = presetBundle();
    const used = new Set();
    for (const [id, p] of entries(presets)) {
        const icon = elementOf(p, 'icon');
        if (!icon) continue;
        assert.ok(icon.base64Image && icon.base64Image.startsWith('data:image/png;base64,'), id + ' icon is not a PNG data URI');
        assert.deepStrictEqual(pngSize(icon.base64Image), { width: 96, height: 96 }, id);
        used.add(icon.base64Image);
    }
    assert.ok(ICON_DATA.undo, 'icons.js has no undo icon');
    assert.deepStrictEqual(pngSize(ICON_DATA.undo), { width: 96, height: 96 });
    assert.ok(used.has(ICON_DATA.undo), 'the undo icon is used by a preset');
});

test('every preset is listed in exactly one group and every listed preset exists', () => {
    const { structure, presets } = presetBundle();
    const listed = listedIds(structure);
    assert.strictEqual(new Set(listed).size, listed.length, 'a preset is listed twice');
    listed.forEach((id) => assert.ok(presets[id], 'listed but missing: ' + id));
    Object.keys(presets).forEach((id) => assert.ok(listed.includes(id), 'not listed: ' + id));
    assert.deepStrictEqual(structure.map((s) => s.id), ['timer_a', 'timer_b', 'both', 'messages', 'sync', 'agenda', 'displays']);
    structure.forEach((s) => {
        assert.ok(s.name);
        s.definitions.forEach((g) => { assert.strictEqual(g.type, 'simple'); assert.ok(g.id && g.name && g.presets.length); });
    });
});

test('timer A and timer B have the same buttons except the A-only ones', () => {
    const { presets } = presetBundle();
    const suffixes = (prefix) => Object.keys(presets).filter((id) => id.startsWith(prefix)).map((id) => id.slice(prefix.length)).sort();
    const a = suffixes('a_');
    const b = suffixes('b_');
    assert.deepStrictEqual(a.filter((s) => !b.includes(s)), ['bar_off', 'bar_on', 'mode_agenda', 'semaforo_off', 'semaforo_on', 'undo']);
    assert.deepStrictEqual(b.filter((s) => !a.includes(s)), []);
    ['toggle', 'start', 'pause', 'reset', 'sub_min', 'add_min', 't60', 't300', 't600', 't900', 't1800', 't3600',
        'mode_countdown', 'mode_countup', 'mode_timeofday', 'mode_logo', 'hours', 'minutes', 'seconds'].forEach((s) => assert.ok(b.includes(s), 'b_' + s));
});

test('the toggle buttons show the clock of their timer', () => {
    const { presets } = presetBundle();
    assert.ok(elementOf(presets.a_toggle, 'label').text.includes('$(smart-timer-pro:time)'));
    assert.ok(elementOf(presets.b_toggle, 'label').text.includes('$(smart-timer-pro:t2_time)'));
    assert.ok(elementOf(presets.a_hours, 'label').text.includes('$(smart-timer-pro:hours)'));
    assert.ok(elementOf(presets.b_seconds, 'label').text.includes('$(smart-timer-pro:t2_seconds)'));
});

test('the message slot buttons show the text and the destination', () => {
    const { presets } = presetBundle();
    for (let n = 1; n <= 5; n++) {
        const p = presets['msg_slot_' + n];
        const label = elementOf(p, 'label').text;
        assert.ok(label.includes(`$(smart-timer-pro:msg_${n})`), 'text ' + n);
        assert.ok(label.includes(`$(smart-timer-pro:msg_${n}_target)`), 'destination ' + n);
        assert.deepStrictEqual(stepActions(p), [{ actionId: 'trigger_msg', options: { slot: n, destination: 'saved' } }]);
        const live = p.feedbacks.filter((f) => f.feedbackId === 'message_live');
        assert.deepStrictEqual(live.map((f) => [f.options.timer, f.options.slot]).sort(), [['main', n], ['timer2', n]]);
    }
    for (const [id, timer] of [['msg_toggle_a', 'main'], ['msg_toggle_b', 'timer2'], ['msg_toggle_ab', 'both']]) {
        assert.deepStrictEqual(stepActions(presets[id]), [{ actionId: 'toggle_msg', options: { timer } }]);
    }
    assert.deepStrictEqual(stepActions(presets.msg_hide_all), [{ actionId: 'hide_msg', options: { timer: 'both' } }]);
});

const V400_PRESET_EQUIVALENTS = {
    smart_timer: 'a_toggle', go_start: 'a_start', pause_stop: 'a_pause', smart_message: 'msg_toggle_a', reset_last: 'a_reset',
    trigger_msg_1: 'msg_slot_1', trigger_msg_2: 'msg_slot_2', trigger_msg_3: 'msg_slot_3', trigger_msg_4: 'msg_slot_4', trigger_msg_5: 'msg_slot_5',
    mode_countdown: 'a_mode_countdown', mode_countup: 'a_mode_countup', mode_timeofday: 'a_mode_timeofday', mode_logo: 'a_mode_logo', mode_agenda: 'a_mode_agenda',
    reset_60: 'a_t60', reset_300: 'a_t300', reset_600: 'a_t600', reset_900: 'a_t900', reset_1800: 'a_t1800', reset_3600: 'a_t3600',
    add_min: 'a_add_min', sub_min: 'a_sub_min', bar_on: 'a_bar_on', bar_off: 'a_bar_off', semaforo_on: 'a_semaforo_on', semaforo_off: 'a_semaforo_off',
    agenda_start: 'agenda_start', agenda_next: 'agenda_next', agenda_stop: 'agenda_stop', agenda_display: 'agenda_display',
    display_hours: 'a_hours', display_minutes: 'a_minutes', display_seconds: 'a_seconds',
    sync_display_hours: 'sync_display_hours', sync_display_minutes: 'sync_display_minutes', sync_display_seconds: 'sync_display_seconds', sync_display_ms: 'sync_display_ms',
    sync_now: 'sync_now', sync_follow: 'sync_follow', sync_start: 'sync_start', sync_pause: 'sync_pause', sync_reset: 'sync_reset',
};

test('every v4.0.0 preset has an equivalent', () => {
    const { presets } = presetBundle();
    for (const [old, now] of Object.entries(V400_PRESET_EQUIVALENTS)) assert.ok(presets[now], `${old} -> ${now} is missing`);
});

test('the sync buttons flag a lost signal and the follow button its state', () => {
    const { COLORS } = lib('colors');
    const { presets } = presetBundle();
    for (const id of ['sync_follow', 'sync_now', 'sync_start', 'sync_pause', 'sync_reset', 'sync_display_hours', 'sync_display_ms']) {
        const lost = presets[id].feedbacks.find((f) => f.feedbackId === 'sync_connected_state');
        assert.ok(lost, id + ' does not flag a lost signal');
        assert.strictEqual(lost.styleOverrides[0].override, COLORS.EXPIRED);
    }
    const follow = presets.sync_follow.feedbacks.find((f) => f.feedbackId === 'sync_follow_state');
    assert.strictEqual(follow.styleOverrides[0].override, COLORS.MESSAGE);
    assert.strictEqual(presets.sync_follow.feedbacks.at(-1).feedbackId, 'sync_connected_state');
});

test('LAYOUT holds the numbers to tune after looking at the real buttons', () => {
    const { LAYOUT } = lib('presets');
    for (const key of ['borderWidth', 'cornerRadius']) assert.strictEqual(typeof LAYOUT[key], 'number', key);
    for (const key of ['icon', 'label', 'display']) {
        ['x', 'y', 'width', 'height'].forEach((k) => assert.strictEqual(typeof LAYOUT[key][k], 'number', key + '.' + k));
    }
});

test('the icon and the text stay inside the border, so they never overlap it on a 72x72 button', () => {
    const { LAYOUT } = lib('presets');
    const edge = (LAYOUT.borderWidth / 72) * 100; // the border, as a percentage of a 72 px button
    for (const key of ['icon', 'label', 'display']) {
        const b = LAYOUT[key];
        assert.ok(b.x >= edge && b.x + b.width <= 100 - edge, `${key} is inside the border horizontally (${b.x}..${b.x + b.width}, border ${edge.toFixed(1)}%)`);
        assert.ok(b.y >= edge && b.y + b.height <= 100 - edge, `${key} is inside the border vertically (${b.y}..${b.y + b.height}, border ${edge.toFixed(1)}%)`);
    }
    // the icon sits above the label, not on top of it
    assert.ok(LAYOUT.icon.y + LAYOUT.icon.height <= LAYOUT.label.y, 'the icon ends where the label starts');
    // and every preset really uses those boxes
    const { presets } = presetBundle();
    const boxes = new Set(['icon', 'label', 'display'].map((k) => JSON.stringify([LAYOUT[k].x, LAYOUT[k].y, LAYOUT[k].width, LAYOUT[k].height])));
    for (const [id, preset] of Object.entries(presets)) {
        preset.elements.filter((e) => e.id !== 'frame').forEach((e) => {
            assert.ok(boxes.has(JSON.stringify([e.x, e.y, e.width, e.height])), `${id}.${e.id} uses a LAYOUT box`);
        });
    }
});

// --- the module entry, the version and the docs (Task 7) ---

const MAIN_SRC = () => fs.readFileSync(path.join(MODULE_DIR, 'main.mjs'), 'utf8').replace(/\r\n/g, '\n');

test('the entry has no runEntrypoint and exports the class and the upgrade scripts', () => {
    const src = MAIN_SRC();
    assert.ok(!src.includes('runEntrypoint'));
    assert.ok(/export default class SmartTimerProInstance extends InstanceBase/.test(src));
    assert.ok(/export \{ UpgradeScripts \}|export const UpgradeScripts/.test(src));
    assert.strictEqual(readJson('package.json').main, 'main.mjs');
    assert.ok(!fs.existsSync(path.join(MODULE_DIR, 'main.js')), 'the old main.js is gone');
});

test('the entry builds its definitions from lib', () => {
    const src = MAIN_SRC();
    for (const name of ['actions', 'feedbacks', 'presets', 'variables', 'client', 'upgrades', 'status']) {
        assert.ok(src.includes(`./lib/${name}.js`), 'does not import lib/' + name);
    }
    assert.ok(src.includes('setPresetDefinitions(structure, presets)'));
});

test('the entry never captures the port or the PIN once', () => {
    const src = MAIN_SRC();
    assert.ok(!/const port\s*=/.test(src));
    assert.ok(!/const pin\s*=/.test(src));
    assert.ok(src.includes('getConfig: () => this.config'));
});

test('the entry reports a wrong PIN and a missing host as statuses', () => {
    const src = MAIN_SRC();
    for (const s of ['InstanceStatus.AuthenticationFailure', 'InstanceStatus.BadConfig', 'InstanceStatus.ConnectionFailure', 'InstanceStatus.Ok']) {
        assert.ok(src.includes(s), 'never sets ' + s);
    }
});

test('the entry states that Companion 5.0 or later is needed', () => {
    assert.ok(/Companion 5\.0/.test(MAIN_SRC()));
});

test('the entry loads with the real base', async (t) => {
    if (!fs.existsSync(path.join(MODULE_DIR, 'node_modules', '@companion-module', 'base'))) return t.skip('module dependencies not installed');
    const mod = await import(require('node:url').pathToFileURL(path.join(MODULE_DIR, 'main.mjs')).href);
    assert.strictEqual(typeof mod.default, 'function');
    assert.ok(Array.isArray(mod.UpgradeScripts) && mod.UpgradeScripts.length >= 1);
    const instance = Object.create(mod.default.prototype);
    const fields = mod.default.prototype.getConfigFields.call(instance);
    assert.deepStrictEqual(fields.map((f) => f.id).filter((id) => ['host', 'port', 'pin'].includes(id)), ['host', 'port', 'pin']);
});

test('the version is 4.1.0 everywhere', () => {
    const root = path.join(__dirname, '..');
    const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
    assert.strictEqual(JSON.parse(read('package.json')).version, '4.1.0');
    const lock = JSON.parse(read('package-lock.json'));
    assert.strictEqual(lock.version, '4.1.0');
    assert.strictEqual(lock.packages[''].version, '4.1.0');
    assert.strictEqual(readJson('package.json').version, '4.1.0');
    assert.strictEqual(readJson('companion', 'manifest.json').version, '4.1.0');
    assert.ok(read('README.md').includes('Vers%C3%A3o-4.1.0-green'));
    assert.ok(read('README.md').includes('Smart Timer Pro Setup 4.1.0.exe'));
    assert.ok(/^## \[4\.1\.0\] - /m.test(read('docs', 'CHANGELOG.md')));
    assert.ok(read('docs', 'CHANGELOG.md').indexOf('## [4.1.0]') < read('docs', 'CHANGELOG.md').indexOf('## [4.0.0]'));
    assert.ok(read('docs', 'API.md').includes('"version": "4.1.0"'));
});

test('the Companion guide covers the new module and its verification checklist', () => {
    const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'COMPANION.md'), 'utf8');
    for (const needle of ['Companion 5.0', 'Timer A', 'Timer B', 'Verification checklist', 'message_live', 'External Sync', 'Authentication']) {
        assert.ok(doc.includes(needle), 'docs/COMPANION.md does not mention ' + needle);
    }
    assert.ok(!doc.includes('v3.4+'), 'the old border note is gone');
    const help = fs.readFileSync(path.join(MODULE_DIR, 'companion', 'HELP.md'), 'utf8');
    assert.ok(help.includes('Companion 5.0'));
});

// --- fixes from the final review ---

test('client gives up on a request that never answers and reports the timer as down', async () => {
    const { createClient } = lib('client');
    let signals = 0;
    const hang = (url, opts) => new Promise((resolve, reject) => {
        if (!opts || !opts.signal) return; // no timeout signal: this request hangs for ever
        signals++;
        opts.signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
    const client = createClient({ getConfig: () => ({ host: 'h', port: '3000', pin: '' }), fetchImpl: hang, timeoutMs: 30 });
    const within = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('HUNG'), 500))]);
    assert.deepStrictEqual(await within(client.getStatus()), { ok: false, reason: 'down' });
    assert.deepStrictEqual(await within(client.send('start')), { ok: false, reason: 'down' });
    assert.strictEqual(signals, 2);
});

test('Both leaves out a timer that is switched off in the app', () => {
    const off = statusWith({ timer2: { enabled: false, running: false } });
    assert.deepStrictEqual(cmds('start', { timer: 'both' }, off), ['start']);
    assert.deepStrictEqual(cmds('pause', { timer: 'both' }, off), ['pause']);
    assert.deepStrictEqual(cmds('reset', { timer: 'both', sec: 60 }, off), ['reset?sec=60']);
    assert.deepStrictEqual(cmds('toggle_playback', { timer: 'both' }, off), ['start']);
    // an explicit choice of the switched-off timer is still sent
    assert.deepStrictEqual(cmds('start', { timer: 'timer2' }, off), ['timer2/start']);
    // an app without the second-timer data still gets both
    assert.deepStrictEqual(cmds('start', { timer: 'both' }, statusWith({ timer2: null })), ['start', 'timer2/start']);
});
