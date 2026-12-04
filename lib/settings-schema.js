// lib/settings-schema.js
// One rule per setting the server stores. POST /api/settings and the profile import only take
// what passes these rules; the settings file itself is read at startup without validation, so
// a file written by an older version keeps loading.
//
// Rule types:
//   { type: 'boolean' }
//   { type: 'number', min, max, integer? }   a numeric string is accepted and stored as a number
//   { type: 'string', maxLength }
//   { type: 'color' }                        #RRGGBB
//   { type: 'enum', values: [...] }          a numeric string matches a numeric value
//   { type: 'array', maxItems }
//   { type: 'object' }
// plus `nullable: true` where null is a valid value.

const PERCENT = { type: 'number', min: 0, max: 100 };
const TIMER_SIZE = { type: 'number', min: 4, max: 40 };
const PORT = { type: 'number', min: 1, max: 65535, integer: true };
// longest time the display can show (99:59:59)
const MAX_SECONDS = 359999;
const DURATION = { type: 'number', min: 1, max: MAX_SECONDS };
const NAME = { type: 'string', maxLength: 255 };
// what the operator calls a timer on the control panel and the displays
const TIMER_NAME = { type: 'string', maxLength: 24 };
const URL = { type: 'string', maxLength: 2048 };
// Electron display ids are 64-bit integers picked by the operating system
const DISPLAY_ID = {
    type: 'number',
    min: -Number.MAX_SAFE_INTEGER,
    max: Number.MAX_SAFE_INTEGER,
    integer: true,
    nullable: true
};
// position and size of a display window on the desktop; negative on a monitor to the left
const WINDOW_BOUND = { type: 'number', min: -1000000, max: 1000000 };
// the main presenter window starts with no saved position or size
const WINDOW_BOUND_OR_NULL = { type: 'number', min: -1000000, max: 1000000, nullable: true };

const SETTINGS_SCHEMA = {
    // main timer
    fontFamily: NAME,
    colorNormal: { type: 'color' },
    colorWarning: { type: 'color' },
    colorDanger: { type: 'color' },
    colorExpired: { type: 'color' },
    bgColor: { type: 'color' },
    bgMode: { type: 'enum', values: ['color', 'transparent'] },
    colorTheme: { type: 'string', maxLength: 64 },
    showHours: { type: 'boolean' },
    showSeconds: { type: 'boolean' },
    timerX: PERCENT,
    timerY: PERCENT,
    timerSize: TIMER_SIZE,

    // behaviour
    warningThreshold: { type: 'number', min: 5, max: MAX_SECONDS },
    dangerThreshold: { type: 'number', min: 1, max: MAX_SECONDS },
    stopAtZero: { type: 'boolean' },
    flashTimes: { type: 'enum', values: [3, 6, 8, 'infinite'] },
    audioEndEnabled: { type: 'boolean' },
    audioWarningEnabled: { type: 'boolean' },
    audioDangerEnabled: { type: 'boolean' },

    // logo, messages, indicators, clock
    logoFit: { type: 'enum', values: ['contain', 'cover', 'fill'] },
    captionFont: NAME,
    statusIndicator: { type: 'enum', values: ['none', 'bar', 'semaforo'] },
    barX: PERCENT,
    barY: PERCENT,
    barWidth: { type: 'number', min: 5, max: 100 },
    barHeight: { type: 'number', min: 4, max: 60 },
    semaforoX: PERCENT,
    semaforoY: PERCENT,
    semaforoSize: { type: 'number', min: 20, max: 120 },
    showClock: { type: 'boolean' },
    clockX: PERCENT,
    clockY: PERCENT,

    // second timer
    timer2ShowSeconds: { type: 'boolean' },
    timer2ShowHours: { type: 'boolean' },
    timer2ColorNormal: { type: 'color' },
    timer2ColorWarning: { type: 'color' },
    timer2ColorDanger: { type: 'color' },
    timer2ColorExpired: { type: 'color' },
    timer2BgColor: { type: 'color' },
    timer2X: PERCENT,
    timer2Y: PERCENT,
    timer2Size: TIMER_SIZE,
    timer2FontFamily: NAME,
    timer2CaptionFont: NAME,
    timer2BgMode: { type: 'enum', values: ['color', 'transparent'] },
    timer2LogoFit: { type: 'enum', values: ['contain', 'cover', 'fill'] },
    timer2StatusIndicator: { type: 'enum', values: ['none', 'bar', 'semaforo'] },
    timer2BarX: PERCENT,
    timer2BarY: PERCENT,
    timer2BarWidth: { type: 'number', min: 5, max: 100 },
    timer2BarHeight: { type: 'number', min: 4, max: 60 },
    timer2SemaforoX: PERCENT,
    timer2SemaforoY: PERCENT,
    timer2SemaforoSize: { type: 'number', min: 20, max: 120 },
    timer2ShowClock: { type: 'boolean' },
    timer2ClockX: PERCENT,
    timer2ClockY: PERCENT,

    // timer names and on/off switches (main, second and external sync timer)
    mainTimerName: TIMER_NAME,
    timer2Name: TIMER_NAME,
    mainTimerEnabled: { type: 'boolean' },
    timer2Enabled: { type: 'boolean' },
    syncEnabled: { type: 'boolean' },

    // external sync (syncHost is the Resolume IP, syncPixeraHost the Pixera IP)
    syncProvider: { type: 'enum', values: ['none', 'resolume', 'pixera', 'http', 'osc'] },
    syncHost: URL,
    syncPixeraHost: URL,
    syncPort: PORT,
    syncTarget: { type: 'string', maxLength: 64 },
    syncFollow: { type: 'boolean' },
    syncHttpUrl: URL,
    syncHttpPath: NAME,
    syncHttpDuration: DURATION,
    syncDuration: DURATION,
    syncOscPort: PORT,
    syncOscAddress: NAME,
    syncOscMode: { type: 'enum', values: ['position', 'seconds'] },
    syncPixeraPort: PORT,
    syncPixeraTimeline: NAME,
    syncPixeraFraming: { type: 'enum', values: ['delimiter', 'header'] },

    // application, displays and windows
    language: { type: 'enum', values: ['en', 'pt'] },
    autoOpenPresenter: { type: 'boolean' },
    presenterDisplayId: DISPLAY_ID,
    presenterSyncDisplayId: DISPLAY_ID,
    presenter2DisplayId: DISPLAY_ID,
    presenterWindowX: WINDOW_BOUND_OR_NULL,
    presenterWindowY: WINDOW_BOUND_OR_NULL,
    presenterWindowW: WINDOW_BOUND_OR_NULL,
    presenterWindowH: WINDOW_BOUND_OR_NULL,
    syncWindowX: WINDOW_BOUND,
    syncWindowY: WINDOW_BOUND,
    syncWindowW: WINDOW_BOUND,
    syncWindowH: WINDOW_BOUND,
    timer2WindowX: WINDOW_BOUND,
    timer2WindowY: WINDOW_BOUND,
    timer2WindowW: WINDOW_BOUND,
    timer2WindowH: WINDOW_BOUND,
    hotkeys: { type: 'object' },

    // security and integrations
    apiPin: { type: 'string', maxLength: 64 },
    httpsEnabled: { type: 'boolean' },
    webhookUrl: URL,
    oscEnabled: { type: 'boolean' },
    oscHost: NAME,
    oscPort: PORT,
    oscPath: NAME,

    // lists kept inside the settings (they travel in an event profile)
    visualPresets: { type: 'array', maxItems: 4 },
    defaultPresets: { type: 'array', maxItems: 50 },
    customPresets: { type: 'array', maxItems: 500 },
    agenda: { type: 'array', maxItems: 500 },
    agendaAutoNext: { type: 'boolean' }
};

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const NUMERIC_RE = /^[+-]?(\d+\.?\d*|\.\d+)$/;

function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// a number, or a string that is nothing but a number; anything else is undefined
function toNumber(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
    if (typeof v !== 'string') return undefined;
    const text = v.trim();
    if (!NUMERIC_RE.test(text)) return undefined;
    return Number(text);
}

// -> { value } when valid (already converted), { error } with the reason when not
function checkValue(rule, v) {
    if (v === null) {
        return rule.nullable ? { value: null } : { error: 'null is not allowed' };
    }
    switch (rule.type) {
    case 'boolean':
        return typeof v === 'boolean' ? { value: v } : { error: 'expected true or false' };
    case 'number': {
        const n = toNumber(v);
        if (n === undefined) return { error: 'expected a number' };
        if (rule.integer && !Number.isInteger(n)) return { error: 'expected a whole number' };
        if (n < rule.min || n > rule.max) {
            return { error: 'expected a number from ' + rule.min + ' to ' + rule.max };
        }
        return { value: n };
    }
    case 'string':
        if (typeof v !== 'string') return { error: 'expected text' };
        if (v.length > rule.maxLength) return { error: 'expected at most ' + rule.maxLength + ' characters' };
        return { value: v };
    case 'color':
        return typeof v === 'string' && COLOR_RE.test(v) ? { value: v } : { error: 'expected a #RRGGBB color' };
    case 'enum': {
        if (rule.values.includes(v)) return { value: v };
        const n = typeof v === 'string' ? toNumber(v) : undefined;
        if (n !== undefined && rule.values.includes(n)) return { value: n };
        return { error: 'expected one of ' + rule.values.join(', ') };
    }
    case 'array':
        if (!Array.isArray(v)) return { error: 'expected a list' };
        if (v.length > rule.maxItems) return { error: 'expected at most ' + rule.maxItems + ' items' };
        return { value: v };
    case 'object':
        return isPlainObject(v) ? { value: v } : { error: 'expected an object' };
    default:
        return { error: 'no rule for this type' };
    }
}

// patch: partial settings object as received.
// -> { value, errors }: value has only the valid keys, already converted; errors has one line
//    per unknown key ("unknown setting: x") or invalid value ("invalid value for x: ...").
function validateSettingsPatch(patch) {
    const value = {};
    const errors = [];
    if (!isPlainObject(patch)) {
        errors.push('settings must be an object');
        return { value, errors };
    }
    Object.keys(patch).forEach((key) => {
        if (!has(SETTINGS_SCHEMA, key)) {
            errors.push('unknown setting: ' + key);
            return;
        }
        const checked = checkValue(SETTINGS_SCHEMA[key], patch[key]);
        if (has(checked, 'error')) {
            errors.push('invalid value for ' + key + ': ' + checked.error);
            return;
        }
        value[key] = checked.value;
    });
    return { value, errors };
}

// A settings file written by v3.0.1 kept the Pixera IP in syncHost, shared with Resolume.
// saved: settings as read from disk or from a profile -> a copy where Pixera has its own host.
function migrateSavedSettings(saved) {
    if (!isPlainObject(saved)) return saved;
    const out = { ...saved };
    // only when Pixera was the source: with Resolume or HTTP, syncHost held that source's address
    if (out.syncPixeraHost === undefined && out.syncProvider === 'pixera' && typeof out.syncHost === 'string') {
        out.syncPixeraHost = out.syncHost;
    }
    return out;
}

module.exports = { SETTINGS_SCHEMA, validateSettingsPatch, migrateSavedSettings };
