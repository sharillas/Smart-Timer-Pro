// Pure helpers for the output manager in main.js (Display and Window outputs of each timer).
// No electron import here, so everything can be tested with plain Node.

const TIMERS = {
    main: {
        view: '',
        title: 'Smart Timer Pro - Presenter',
        displayIdKey: 'presenterDisplayId',
        boundsKeys: { x: 'presenterWindowX', y: 'presenterWindowY', w: 'presenterWindowW', h: 'presenterWindowH' },
        defaultSize: { w: 800, h: 300 },
        transparent: true,
        bgModeKey: 'bgMode'
    },
    timer2: {
        view: 'timer2',
        title: 'Smart Timer Pro - Second Timer',
        displayIdKey: 'presenter2DisplayId',
        boundsKeys: { x: 'timer2WindowX', y: 'timer2WindowY', w: 'timer2WindowW', h: 'timer2WindowH' },
        defaultSize: { w: 640, h: 220 },
        transparent: true,
        bgModeKey: 'timer2BgMode'
    },
    sync: {
        view: 'sync',
        title: 'Smart Timer Pro - External Sync',
        displayIdKey: 'presenterSyncDisplayId',
        boundsKeys: { x: 'syncWindowX', y: 'syncWindowY', w: 'syncWindowW', h: 'syncWindowH' },
        defaultSize: { w: 640, h: 220 },
        transparent: false,
        bgModeKey: null
    }
};

const KINDS = ['display', 'window'];
const MIN_WIDTH = 320;
const MIN_HEIGHT = 120;

// The first screen is the primary one; everything else is external.
function externalDisplays(displays) {
    return (displays || []).slice(1);
}

// The saved screen if it is external, otherwise the first external one, otherwise null.
function pickDisplay(displays, savedId) {
    const external = externalDisplays(displays);
    if (!external.length) return null;
    if (savedId !== undefined && savedId !== null && savedId !== '') {
        const found = external.find((d) => d.id === Number(savedId));
        if (found) return found;
    }
    return external[0];
}

function savedBounds(timer, settings, work, defaults) {
    const keys = timer.boundsKeys;
    const s = settings || {};
    const out = { width: defaults.w, height: defaults.h };
    if (Number.isFinite(s[keys.x]) && Number.isFinite(s[keys.y])) {
        const x = Math.round(s[keys.x]);
        const y = Math.round(s[keys.y]);
        if (work) {
            out.x = Math.min(Math.max(x, work.x), work.x + work.width - 120);
            out.y = Math.min(Math.max(y, work.y), work.y + work.height - 60);
        } else {
            out.x = x;
            out.y = y;
        }
    }
    if (Number.isFinite(s[keys.w]) && s[keys.w] >= MIN_WIDTH) out.width = Math.round(s[keys.w]);
    if (Number.isFinite(s[keys.h]) && s[keys.h] >= MIN_HEIGHT) out.height = Math.round(s[keys.h]);
    return out;
}

// BrowserWindow options (without icon and webPreferences, which need paths from main.js).
// ctx = { displays, settings, transparent }. null when a display output has no external screen.
function windowOutputOptions(timerKey, kind, ctx) {
    const timer = TIMERS[timerKey];
    if (!timer || KINDS.indexOf(kind) < 0) return null;
    const c = ctx || {};
    const displays = c.displays || [];
    const settings = c.settings || {};
    // main and timer2 can have a transparent background (frameless window); the sync view always
    // paints an opaque black one, so it keeps its frame
    const transparent = c.transparent === true && timer.transparent === true;

    const opts = {
        title: timer.title,
        backgroundColor: transparent ? '#00000000' : '#000000',
        show: false,
        autoHideMenuBar: true
    };

    if (kind === 'display') {
        const target = pickDisplay(displays, settings[timer.displayIdKey]);
        if (!target) return null;
        const b = target.bounds;
        opts.x = b.x;
        opts.y = b.y;
        opts.width = b.width;
        opts.height = b.height;
        opts.fullscreen = true;
        opts.frame = false;
        opts.resizable = false;
        opts.thickFrame = false;
        if (transparent) opts.transparent = true;
        return opts;
    }

    const work = displays[0] ? displays[0].workArea : null;
    Object.assign(opts, savedBounds(timer, settings, work, timer.defaultSize));
    opts.resizable = true;
    opts.alwaysOnTop = true;
    if (transparent) {
        opts.frame = false;
        opts.thickFrame = false;
        opts.transparent = true;
        opts.hasShadow = false;
    }
    return opts;
}

function outputUrl(timerKey, base) {
    const timer = TIMERS[timerKey];
    const view = timer && timer.view ? '?view=' + timer.view : '';
    return base + '/presenter.html' + view;
}

// A timer that is switched off (Settings > the *Enabled switches) refuses to open outputs.
// A missing key counts as on, so a settings object from before phase 6 keeps working.
const ENABLED_KEYS = { main: 'mainTimerEnabled', timer2: 'timer2Enabled', sync: 'syncEnabled' };
function isTimerEnabled(timerKey, settings) {
    const key = ENABLED_KEYS[timerKey];
    if (!key) return true;
    return !(settings && settings[key] === false);
}

// status = { main: { display, window }, timer2: {...}, sync: {...} } (booleans).
// displays is needed for the "no external screen" check.
function canOpen(status, timerKey, kind, displays) {
    if (!TIMERS[timerKey] || KINDS.indexOf(kind) < 0) return { ok: false, reason: 'invalid' };
    const mine = (status && status[timerKey]) || {};
    if (mine[kind]) return { ok: false, reason: 'already_open' };
    const other = kind === 'display' ? 'window' : 'display';
    if (mine[other]) return { ok: false, reason: 'other_open' };
    if (kind === 'display' && !externalDisplays(displays).length) return { ok: false, reason: 'no_display' };
    return { ok: true };
}

// open = [{ timerKey, displayId }] for every display output that is open.
// Returns the timers whose screen is no longer an external screen (unplugged or promoted to primary).
function lostDisplayOutputs(open, displays) {
    const ids = externalDisplays(displays).map((d) => d.id);
    return (open || []).filter((o) => ids.indexOf(o.displayId) < 0).map((o) => o.timerKey);
}

// Adds the API PIN as ?pin= (or &pin=) when one is set.
function withPin(url, pin) {
    if (pin === undefined || pin === null || pin === '') return url;
    return url + (url.indexOf('?') < 0 ? '?' : '&') + 'pin=' + encodeURIComponent(String(pin));
}

module.exports = {
    TIMERS,
    KINDS,
    externalDisplays,
    pickDisplay,
    windowOutputOptions,
    outputUrl,
    canOpen,
    isTimerEnabled,
    lostDisplayOutputs,
    withPin
};
