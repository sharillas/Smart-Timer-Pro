const { test } = require('node:test');
const assert = require('node:assert');
const outputs = require('../lib/outputs');

// fake screens: the first is always the primary one
function screenOf(id, x, w, h) {
    return { id, bounds: { x, y: 0, width: w, height: h }, workArea: { x, y: 0, width: w, height: h - 40 } };
}
const PRIMARY = screenOf(1, 0, 1920, 1080);
const EXTERNAL = screenOf(2, 1920, 1280, 720);
const EXTERNAL_B = screenOf(3, 3200, 1024, 768);
const ONE = [PRIMARY];
const TWO = [PRIMARY, EXTERNAL];
const THREE = [PRIMARY, EXTERNAL, EXTERNAL_B];

test('TIMERS describes the three timers', () => {
    assert.deepStrictEqual(Object.keys(outputs.TIMERS), ['main', 'timer2', 'sync']);
    assert.deepStrictEqual(Object.values(outputs.TIMERS).map((t) => t.view), ['', 'timer2', 'sync']);
    assert.deepStrictEqual(Object.values(outputs.TIMERS).map((t) => t.displayIdKey),
        ['presenterDisplayId', 'presenter2DisplayId', 'presenterSyncDisplayId']);
    assert.deepStrictEqual(outputs.TIMERS.main.boundsKeys,
        { x: 'presenterWindowX', y: 'presenterWindowY', w: 'presenterWindowW', h: 'presenterWindowH' });
    assert.deepStrictEqual(outputs.TIMERS.timer2.boundsKeys,
        { x: 'timer2WindowX', y: 'timer2WindowY', w: 'timer2WindowW', h: 'timer2WindowH' });
    assert.deepStrictEqual(outputs.TIMERS.sync.boundsKeys,
        { x: 'syncWindowX', y: 'syncWindowY', w: 'syncWindowW', h: 'syncWindowH' });
    assert.deepStrictEqual(outputs.TIMERS.main.defaultSize, { w: 800, h: 300 });
    assert.deepStrictEqual(outputs.TIMERS.timer2.defaultSize, { w: 640, h: 220 });
    assert.deepStrictEqual(outputs.TIMERS.sync.defaultSize, { w: 640, h: 220 });
    Object.values(outputs.TIMERS).forEach((t) => assert.ok(t.title));
});

test('externalDisplays drops the primary screen', () => {
    assert.deepStrictEqual(outputs.externalDisplays(ONE), []);
    assert.deepStrictEqual(outputs.externalDisplays(THREE), [EXTERNAL, EXTERNAL_B]);
    assert.deepStrictEqual(outputs.externalDisplays([]), []);
});

test('pickDisplay: null with one screen, first external otherwise', () => {
    assert.strictEqual(outputs.pickDisplay(ONE, null), null);
    assert.strictEqual(outputs.pickDisplay(ONE, 1), null);
    assert.strictEqual(outputs.pickDisplay(TWO, null), EXTERNAL);
    assert.strictEqual(outputs.pickDisplay(TWO, ''), EXTERNAL);
    assert.strictEqual(outputs.pickDisplay(TWO, undefined), EXTERNAL);
});

test('pickDisplay: the saved external screen wins, the primary or a missing one does not', () => {
    assert.strictEqual(outputs.pickDisplay(THREE, 3), EXTERNAL_B);
    assert.strictEqual(outputs.pickDisplay(THREE, '3'), EXTERNAL_B);
    assert.strictEqual(outputs.pickDisplay(THREE, 1), EXTERNAL);
    assert.strictEqual(outputs.pickDisplay(THREE, 99), EXTERNAL);
});

test('windowOutputOptions: display without an external screen is null', () => {
    ['main', 'timer2', 'sync'].forEach((k) => {
        assert.strictEqual(outputs.windowOutputOptions(k, 'display', { displays: ONE, settings: {}, transparent: false }), null);
    });
});

test('windowOutputOptions: display fills the external screen without a frame', () => {
    const o = outputs.windowOutputOptions('main', 'display', { displays: TWO, settings: {}, transparent: false });
    assert.strictEqual(o.fullscreen, true);
    assert.strictEqual(o.frame, false);
    assert.strictEqual(o.resizable, false);
    assert.deepStrictEqual([o.x, o.y, o.width, o.height], [1920, 0, 1280, 720]);
    assert.ok(!o.transparent);
    assert.strictEqual(o.backgroundColor, '#000000');
});

test('windowOutputOptions: display uses the saved screen of that timer', () => {
    const o = outputs.windowOutputOptions('sync', 'display', {
        displays: THREE, settings: { presenterSyncDisplayId: 3, presenterDisplayId: 2 }, transparent: false
    });
    assert.deepStrictEqual([o.x, o.width, o.height], [3200, 1024, 768]);
    const m = outputs.windowOutputOptions('main', 'display', {
        displays: THREE, settings: { presenterSyncDisplayId: 3, presenterDisplayId: 2 }, transparent: false
    });
    assert.strictEqual(m.x, 1920);
});

test('windowOutputOptions: display with a transparent background', () => {
    const o = outputs.windowOutputOptions('main', 'display', { displays: TWO, settings: {}, transparent: true });
    assert.strictEqual(o.transparent, true);
    assert.strictEqual(o.backgroundColor, '#00000000');
    assert.strictEqual(o.fullscreen, true);
});

test('windowOutputOptions: window has a frame, resizes and stays on top', () => {
    const o = outputs.windowOutputOptions('timer2', 'window', { displays: ONE, settings: {}, transparent: false });
    assert.notStrictEqual(o.frame, false);
    assert.strictEqual(o.resizable, true);
    assert.strictEqual(o.alwaysOnTop, true);
    assert.ok(!o.fullscreen);
    assert.ok(!o.transparent);
    assert.deepStrictEqual([o.width, o.height], [640, 220]);
    assert.strictEqual(o.x, undefined);
    assert.strictEqual(o.y, undefined);
    const m = outputs.windowOutputOptions('main', 'window', { displays: TWO, settings: {}, transparent: false });
    assert.deepStrictEqual([m.width, m.height], [800, 300]);
});

test('windowOutputOptions: window works with an external screen too', () => {
    const o = outputs.windowOutputOptions('sync', 'window', { displays: TWO, settings: {}, transparent: false });
    assert.strictEqual(o.resizable, true);
    assert.ok(!o.fullscreen);
});

test('windowOutputOptions: window restores the saved bounds', () => {
    const settings = { timer2WindowX: 300, timer2WindowY: 200, timer2WindowW: 700, timer2WindowH: 250.4 };
    const o = outputs.windowOutputOptions('timer2', 'window', { displays: ONE, settings, transparent: false });
    assert.deepStrictEqual([o.x, o.y, o.width, o.height], [300, 200, 700, 250]);
});

test('windowOutputOptions: every timer reads its own bounds keys', () => {
    const settings = {
        presenterWindowX: 10, presenterWindowY: 11, presenterWindowW: 500, presenterWindowH: 200,
        syncWindowX: 20, syncWindowY: 21, syncWindowW: 600, syncWindowH: 210
    };
    const main = outputs.windowOutputOptions('main', 'window', { displays: ONE, settings, transparent: false });
    assert.deepStrictEqual([main.x, main.y, main.width, main.height], [10, 11, 500, 200]);
    const sync = outputs.windowOutputOptions('sync', 'window', { displays: ONE, settings, transparent: false });
    assert.deepStrictEqual([sync.x, sync.y, sync.width, sync.height], [20, 21, 600, 210]);
    const t2 = outputs.windowOutputOptions('timer2', 'window', { displays: ONE, settings, transparent: false });
    assert.strictEqual(t2.x, undefined);
});

test('windowOutputOptions: a saved position outside the work area is brought back in', () => {
    const far = { timer2WindowX: 9000, timer2WindowY: 9000 };
    const o = outputs.windowOutputOptions('timer2', 'window', { displays: ONE, settings: far, transparent: false });
    assert.strictEqual(o.x, 1920 - 120);
    assert.strictEqual(o.y, 1040 - 60);
    const neg = { timer2WindowX: -5000, timer2WindowY: -5000 };
    const p = outputs.windowOutputOptions('timer2', 'window', { displays: ONE, settings: neg, transparent: false });
    assert.strictEqual(p.x, 0);
    assert.strictEqual(p.y, 0);
});

test('windowOutputOptions: a size below the minimum goes back to the default', () => {
    const small = { timer2WindowW: 100, timer2WindowH: 50 };
    const o = outputs.windowOutputOptions('timer2', 'window', { displays: ONE, settings: small, transparent: false });
    assert.deepStrictEqual([o.width, o.height], [640, 220]);
    const edge = { presenterWindowW: 320, presenterWindowH: 120 };
    const e = outputs.windowOutputOptions('main', 'window', { displays: ONE, settings: edge, transparent: false });
    assert.deepStrictEqual([e.width, e.height], [320, 120]);
});

test('windowOutputOptions: null or missing saved values are ignored', () => {
    const nulls = { presenterWindowX: null, presenterWindowY: null, presenterWindowW: null, presenterWindowH: null };
    const o = outputs.windowOutputOptions('main', 'window', { displays: ONE, settings: nulls, transparent: false });
    assert.strictEqual(o.x, undefined);
    assert.deepStrictEqual([o.width, o.height], [800, 300]);
    const none = outputs.windowOutputOptions('main', 'window', { displays: ONE, transparent: false });
    assert.deepStrictEqual([none.width, none.height], [800, 300]);
});

test('windowOutputOptions: main timer transparent window has no frame', () => {
    const o = outputs.windowOutputOptions('main', 'window', { displays: ONE, settings: {}, transparent: true });
    assert.strictEqual(o.frame, false);
    assert.strictEqual(o.transparent, true);
    assert.strictEqual(o.hasShadow, false);
    assert.strictEqual(o.backgroundColor, '#00000000');
    assert.strictEqual(o.resizable, true);
    assert.strictEqual(o.alwaysOnTop, true);
});

test('outputUrl for the three timers', () => {
    const base = 'http://127.0.0.1:3000';
    assert.strictEqual(outputs.outputUrl('main', base), base + '/presenter.html');
    assert.strictEqual(outputs.outputUrl('timer2', base), base + '/presenter.html?view=timer2');
    assert.strictEqual(outputs.outputUrl('sync', base), base + '/presenter.html?view=sync');
});

function closedStatus() {
    return { main: { display: false, window: false }, timer2: { display: false, window: false }, sync: { display: false, window: false } };
}

test('canOpen: nothing open means ok', () => {
    assert.deepStrictEqual(outputs.canOpen(closedStatus(), 'main', 'window', TWO), { ok: true });
    assert.deepStrictEqual(outputs.canOpen(closedStatus(), 'main', 'display', TWO), { ok: true });
    assert.deepStrictEqual(outputs.canOpen(closedStatus(), 'sync', 'window', ONE), { ok: true });
});

test('canOpen: a window while the display is open is refused', () => {
    const s = closedStatus();
    s.main.display = true;
    assert.deepStrictEqual(outputs.canOpen(s, 'main', 'window', TWO), { ok: false, reason: 'other_open' });
});

test('canOpen: a display while the window is open is refused', () => {
    const s = closedStatus();
    s.timer2.window = true;
    assert.deepStrictEqual(outputs.canOpen(s, 'timer2', 'display', TWO), { ok: false, reason: 'other_open' });
});

test('canOpen: the same output twice is refused', () => {
    const s = closedStatus();
    s.sync.window = true;
    s.main.display = true;
    assert.deepStrictEqual(outputs.canOpen(s, 'sync', 'window', TWO), { ok: false, reason: 'already_open' });
    assert.deepStrictEqual(outputs.canOpen(s, 'main', 'display', TWO), { ok: false, reason: 'already_open' });
});

test('canOpen: a display without an external screen is refused', () => {
    assert.deepStrictEqual(outputs.canOpen(closedStatus(), 'main', 'display', ONE), { ok: false, reason: 'no_display' });
    assert.deepStrictEqual(outputs.canOpen(closedStatus(), 'main', 'display', []), { ok: false, reason: 'no_display' });
});

test('canOpen: other timers do not count', () => {
    const s = closedStatus();
    s.main.display = true;
    s.timer2.window = true;
    assert.deepStrictEqual(outputs.canOpen(s, 'sync', 'window', TWO), { ok: true });
    assert.deepStrictEqual(outputs.canOpen(s, 'sync', 'display', TWO), { ok: true });
});

test('canOpen: the Web Timer is not part of the status', () => {
    // the status only has display and window; a web key is ignored
    const s = closedStatus();
    s.main.web = true;
    assert.deepStrictEqual(outputs.canOpen(s, 'main', 'window', TWO), { ok: true });
    assert.deepStrictEqual(outputs.canOpen(s, 'main', 'display', TWO), { ok: true });
});

test('canOpen: unknown timer or kind is refused', () => {
    assert.strictEqual(outputs.canOpen(closedStatus(), 'nope', 'window', TWO).ok, false);
    assert.strictEqual(outputs.canOpen(closedStatus(), 'main', 'web', TWO).ok, false);
});

test('lostDisplayOutputs: a display output whose screen is gone has to close', () => {
    const open = [{ timerKey: 'main', displayId: 2 }, { timerKey: 'sync', displayId: 3 }];
    assert.deepStrictEqual(outputs.lostDisplayOutputs(open, TWO), ['sync']);
    assert.deepStrictEqual(outputs.lostDisplayOutputs(open, THREE), []);
    assert.deepStrictEqual(outputs.lostDisplayOutputs(open, ONE), ['main', 'sync']);
    assert.deepStrictEqual(outputs.lostDisplayOutputs([], ONE), []);
});

test('lostDisplayOutputs: a screen that became the primary one counts as lost', () => {
    const open = [{ timerKey: 'main', displayId: 2 }];
    assert.deepStrictEqual(outputs.lostDisplayOutputs(open, [EXTERNAL, PRIMARY]), ['main']);
});

test('after a lost display the output cannot reopen as a display', () => {
    // the sequence main.js runs: close, then a recovery attempt finds no external screen
    const s = closedStatus();
    assert.deepStrictEqual(outputs.canOpen(s, 'main', 'display', ONE), { ok: false, reason: 'no_display' });
});

test('withPin adds the PIN to a URL, URL-encoded', () => {
    assert.strictEqual(outputs.withPin('http://127.0.0.1:3000/api/reset', ''), 'http://127.0.0.1:3000/api/reset');
    assert.strictEqual(outputs.withPin('http://x/api/reset', null), 'http://x/api/reset');
    assert.strictEqual(outputs.withPin('http://x/api/reset', undefined), 'http://x/api/reset');
    assert.strictEqual(outputs.withPin('http://x/api/reset', '1234'), 'http://x/api/reset?pin=1234');
    assert.strictEqual(outputs.withPin('http://x/api/reset', 'a b&c=d/é'), 'http://x/api/reset?pin=a%20b%26c%3Dd%2F%C3%A9');
    assert.strictEqual(outputs.withPin('http://x/api/go?x=1', '12'), 'http://x/api/go?x=1&pin=12');
});

test('outputs.js does not require electron', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'outputs.js'), 'utf8');
    assert.ok(!/require\(\s*['"]electron['"]\s*\)/.test(src));
});

test('a transparent background is allowed for the main and second timers, never for the sync timer', () => {
    for (const key of ['main', 'timer2']) {
        const w = outputs.windowOutputOptions(key, 'window', { displays: TWO, settings: {}, transparent: true });
        assert.strictEqual(w.transparent, true, key + ' Window is transparent');
        assert.strictEqual(w.frame, false, key + ' Window is frameless');
        assert.strictEqual(w.backgroundColor, '#00000000');
        const d = outputs.windowOutputOptions(key, 'display', { displays: TWO, settings: {}, transparent: true });
        assert.strictEqual(d.transparent, true, key + ' Display is transparent');
        assert.strictEqual(d.backgroundColor, '#00000000');
    }
    const w = outputs.windowOutputOptions('sync', 'window', { displays: TWO, settings: {}, transparent: true });
    assert.notStrictEqual(w.frame, false, 'sync Window keeps its frame, so it can be moved');
    assert.ok(!w.transparent, 'sync Window is not transparent');
    assert.strictEqual(w.backgroundColor, '#000000');
    const d = outputs.windowOutputOptions('sync', 'display', { displays: TWO, settings: {}, transparent: true });
    assert.ok(!d.transparent, 'sync Display is not transparent');
    assert.strictEqual(d.backgroundColor, '#000000');
});

test('every timer has a bgModeKey, null for sync', () => {
    assert.strictEqual(outputs.TIMERS.main.bgModeKey, 'bgMode');
    assert.strictEqual(outputs.TIMERS.timer2.bgModeKey, 'timer2BgMode');
    assert.strictEqual(outputs.TIMERS.sync.bgModeKey, null);
    assert.strictEqual(outputs.TIMERS.main.transparent, true);
    assert.strictEqual(outputs.TIMERS.timer2.transparent, true);
    assert.strictEqual(outputs.TIMERS.sync.transparent, false);
});

// --- fix pass after the final review of phase 6 ---

test('fix I-5: isTimerEnabled is false only for a timer whose switch is off', () => {
    assert.strictEqual(typeof outputs.isTimerEnabled, 'function');
    assert.strictEqual(outputs.isTimerEnabled('main', { mainTimerEnabled: false }), false);
    assert.strictEqual(outputs.isTimerEnabled('timer2', { timer2Enabled: false }), false);
    assert.strictEqual(outputs.isTimerEnabled('sync', { syncEnabled: false }), false);
    // each timer reads its own key
    assert.strictEqual(outputs.isTimerEnabled('main', { timer2Enabled: false, syncEnabled: false }), true);
    assert.strictEqual(outputs.isTimerEnabled('timer2', { mainTimerEnabled: false }), true);
    assert.strictEqual(outputs.isTimerEnabled('sync', { mainTimerEnabled: false, timer2Enabled: false }), true);
    for (const key of ['main', 'timer2', 'sync']) {
        assert.strictEqual(outputs.isTimerEnabled(key, { mainTimerEnabled: true, timer2Enabled: true, syncEnabled: true }), true);
        // a missing key, or no settings at all, counts as on
        assert.strictEqual(outputs.isTimerEnabled(key, {}), true);
        assert.strictEqual(outputs.isTimerEnabled(key, undefined), true);
        assert.strictEqual(outputs.isTimerEnabled(key, null), true);
    }
    assert.strictEqual(outputs.isTimerEnabled('nope', { mainTimerEnabled: false }), true);
});

test('fix I-5: main.js refuses a switched-off timer in openOutput before canOpen', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8').replace(/\r\n/g, '\n');
    const start = src.indexOf('function openOutput(');
    assert.ok(start >= 0, 'openOutput exists');
    const body = src.slice(start, src.indexOf('\n}\n', start));
    const enabled = body.indexOf('isTimerEnabled(');
    const can = body.indexOf('canOpen(');
    assert.ok(enabled >= 0, 'openOutput calls isTimerEnabled');
    assert.ok(can > enabled, 'and does it before canOpen');
    assert.match(body.slice(enabled, can), /ok:\s*false,\s*reason:\s*'disabled'/);
    assert.ok(!/screen\.getAllDisplays/.test(body.slice(0, enabled)), 'nothing else runs before the check');
});
