// tests/gui.test.js
// Static guard tests for the operator window (public/index.html).
// The fixture lists every id="..." of public/index.html at v3.0.1 (commit f9aeb51).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const V301_IDS = require('./fixtures/ids-v3.0.1.json');

// ids of v3.0.1 that the new operator window drops on purpose
const REMOVED_IDS = [
    'divider-grid',
    // phase 5: the output row of every strip (Display, Window, Web Timer) replaces the old buttons and selects
    'btn-presenter', 'btn-timer2-presenter', 'btn-sync-presenter', 'display-menu', 'timer2-display', 'sync-display',
];

// names that can be called from an inline handler without being a function of the page script
const NOT_PAGE_FUNCTIONS = ['if', 'confirm'];

function inlineScript() {
    const blocks = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
    return blocks.map((s) => s.replace(/<\/?script>/g, '')).join('\n');
}

function i18nTable() {
    const src = inlineScript().match(/var I18N = (\{[\s\S]*?^\s*\});/m);
    assert.ok(src, 'expected a "var I18N = {...};" object in the script');
    return new Function('return ' + src[1] + ';')();
}

function attributeValues(name) {
    const re = new RegExp('\\s' + name + '="([^"]*)"', 'g');
    const values = [];
    let m;
    while ((m = re.exec(html))) values.push(m[1]);
    return values;
}

test('every v3.0.1 id still exists exactly once', () => {
    const counts = {};
    for (const id of attributeValues('id')) counts[id] = (counts[id] || 0) + 1;
    assert.ok(V301_IDS.length > 100, 'fixture must list the v3.0.1 ids');
    const missing = [];
    const repeated = [];
    for (const id of V301_IDS) {
        if (REMOVED_IDS.includes(id)) continue;
        if (!counts[id]) missing.push(id);
        else if (counts[id] > 1) repeated.push(id);
    }
    assert.deepStrictEqual(missing, [], 'ids missing from index.html');
    assert.deepStrictEqual(repeated, [], 'ids that appear more than once in index.html');
});

test('every i18n key used in the markup exists in EN and PT', () => {
    const I18N = i18nTable();
    const keys = attributeValues('data-i18n').concat(attributeValues('data-i18n-ph'), attributeValues('data-i18n-label'));
    assert.ok(keys.length > 0, 'expected data-i18n keys in the markup');
    const missing = [];
    for (const key of new Set(keys)) {
        for (const lang of ['en', 'pt']) {
            if (typeof I18N[lang][key] !== 'string' || I18N[lang][key] === '') missing.push(lang + '.' + key);
        }
    }
    assert.deepStrictEqual(missing, [], 'i18n keys used in the markup but not translated');
});

test('inline handlers call functions that exist', () => {
    const script = inlineScript();
    const declared = new Set();
    const decl = /function\s+([A-Za-z_$][\w$]*)\s*\(/g;
    let m;
    while ((m = decl.exec(script))) declared.add(m[1]);

    const handlers = html.match(/\son[a-z]+="[^"]*"/g) || [];
    assert.ok(handlers.length > 0, 'expected inline handlers in the markup');
    const called = new Set();
    for (const attr of handlers) {
        // drop quoted text, then keep the bare calls: name( not preceded by a dot
        const code = attr.replace(/^\son[a-z]+="/, '').replace(/'[^']*'/g, "''");
        const call = /(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g;
        while ((m = call.exec(code))) called.add(m[2]);
    }
    assert.ok(called.size > 0, 'expected function calls in the inline handlers');
    const missing = [...called].filter((name) => !NOT_PAGE_FUNCTIONS.includes(name) && !declared.has(name));
    assert.deepStrictEqual(missing.sort(), [], 'inline handlers call functions the script does not define');
});

function rootBlock() {
    const m = html.match(/:root\s*\{([^}]*)\}/);
    assert.ok(m, 'expected a :root { ... } block in the CSS');
    return m[1];
}

test('design tokens are defined', () => {
    const root = rootBlock();
    const expected = {
        '--bg': '#2B2A29',
        '--card': '#383735',
        '--accent': '#5E9BEF',
        '--go': '#4CC38A',
        '--warn': '#F2B94E',
    };
    for (const name of Object.keys(expected)) {
        const m = root.match(new RegExp('(^|[\\s;])' + name + ':\\s*([^;]+);'));
        assert.ok(m, name + ' must be defined in :root');
        assert.strictEqual(m[2].trim().toUpperCase(), expected[name].toUpperCase(), name);
    }
    assert.match(root, /(^|[\s;])--font-mono:\s*[^;]+;/, '--font-mono must be defined in :root');
});

test('fonts are bundled', () => {
    const fontsDir = path.join(__dirname, '..', 'public', 'fonts');
    for (const file of ['inter.woff2', 'jetbrains-mono.woff2']) {
        const full = path.join(fontsDir, file);
        assert.ok(fs.existsSync(full), file + ' must exist in public/fonts');
        assert.ok(fs.statSync(full).size > 20000, file + ' must be larger than 20 kB');
        assert.ok(html.includes("url('/fonts/" + file + "')"), file + ' must be loaded by an @font-face rule');
    }
    assert.ok(!html.includes('fonts.googleapis.com'), 'no request to fonts.googleapis.com');
    assert.ok(!html.includes('fonts.gstatic.com'), 'no request to fonts.gstatic.com');
});

// --- app shell and one strip per timer ---

const STRIP_IDS = ['strip-main', 'strip-timer2', 'strip-sync'];

// where each control lives: ids, and for the controls that never had an id, the call of their inline handler
const STRIP_CONTENT = {
    'strip-main': {
        ids: [
            'strip-main-time', 'strip-main-badge', 'strip-main-progress', 'strip-main-sub',
            'btn-start', 'btn-pause',
            'mode-countdown', 'mode-countup', 'mode-timeofday', 'mode-logo', 'mode-agenda',
            'btn-bar', 'btn-semaforo', 'btn-clock', 'btn-flash',
        ],
        calls: ["api('reset')", 'addTime(60)', 'addTime(-60)'],
    },
    'strip-timer2': {
        ids: [
            'timer2-time', 'timer2-status', 'strip-timer2-badge', 'strip-timer2-progress',
            'timer2-mode-countdown', 'timer2-mode-countup', 'timer2-mode-timeofday', 'timer2-mode-logo',
            'btn-bar2', 'btn-semaforo2', 'btn-clock2',
            'timer2-input',
        ],
        calls: [
            'timer2Set()', "timer2Cmd('start')", "timer2Cmd('pause')", "timer2Cmd('reset')",
            "timer2Cmd('add?sec=60')", "timer2Cmd('add?sec=-60')",
            "timer2Mode('logo')", "toggleIndicator2('bar')", "toggleIndicator2('semaforo')", 'toggleClock2()',
        ],
    },
    'strip-sync': {
        ids: [
            'sync-time', 'sync-status', 'strip-sync-progress',
            'btn-sync-follow',
        ],
        // the connection fields and TEST CONNECTION moved to the sync section of the settings column
        calls: ["syncCmd('now')", 'openSyncGuide()'],
    },
};

function positionOf(needle) {
    const at = html.indexOf(needle);
    assert.ok(at >= 0, 'expected ' + needle + ' in index.html');
    return at;
}

// the markup of one strip: from its id to the next strip (or to #panels after the last one)
function stripMarkup(id) {
    const next = STRIP_IDS[STRIP_IDS.indexOf(id) + 1];
    const start = positionOf('id="' + id + '"');
    const end = positionOf(next ? 'id="' + next + '"' : 'id="panels"');
    assert.ok(start < end, id + ' must come before ' + (next || 'panels'));
    return html.slice(start, end);
}

function assertStripHolds(id) {
    const markup = stripMarkup(id);
    const missingIds = STRIP_CONTENT[id].ids.filter((x) => !markup.includes(' id="' + x + '"'));
    assert.deepStrictEqual(missingIds, [], 'ids that must sit inside #' + id);
    const missingCalls = STRIP_CONTENT[id].calls.filter((x) => !markup.includes(x));
    assert.deepStrictEqual(missingCalls, [], 'controls (by inline handler) that must sit inside #' + id);
}

test('three timer strips exist', () => {
    const found = [];
    const re = /<section class="strip" id="([^"]+)"/g;
    let m;
    while ((m = re.exec(html))) found.push(m[1]);
    assert.deepStrictEqual(found, STRIP_IDS, 'section.strip ids, in order');

    assert.ok(positionOf('<div class="strips">') < positionOf('id="strip-main"'), '.strips wraps the strips');
    const parts = ['strip-ident', 'strip-tag', 'strip-name', 'strip-out', 'strip-badge',
        'strip-time', 'strip-clock', 'strip-progress', 'strip-sub', 'strip-controls'];
    for (const id of STRIP_IDS) {
        const markup = stripMarkup(id);
        const missing = parts.filter((c) => !new RegExp('class="(?:[^"]* )?' + c + '(?: [^"]*)?"').test(markup));
        assert.deepStrictEqual(missing, [], 'parts missing from #' + id);
    }
});

test('strip-main holds the main timer controls', () => {
    assertStripHolds('strip-main');
});

test('strip-timer2 holds the second timer controls', () => {
    assertStripHolds('strip-timer2');
});

test('strip-sync holds the sync timer controls', () => {
    assertStripHolds('strip-sync');
});

test('settings column comes after the main area', () => {
    const header = positionOf('<header class="app-header">');
    const body = positionOf('<div class="app-body">');
    const main = positionOf('<main class="app-main">');
    const panels = positionOf('<div class="panels" id="panels">');
    const mainEnd = positionOf('</main>');
    const settings = positionOf('<aside class="settings-col" id="settings-modal">');
    assert.ok(header < body && body < main, 'header, then .app-body, then .app-main');
    assert.ok(main < panels && panels < mainEnd, '#panels sits inside .app-main');
    assert.ok(mainEnd < settings, 'the settings column comes after the main area');

    // the header keeps the logo, the name and the audio button; the outputs moved to the strips
    const headerMarkup = html.slice(header, positionOf('</header>'));
    assert.ok(headerMarkup.includes(' id="btn-audio"'), 'btn-audio stays in the header');
    assert.ok(!headerMarkup.includes(' id="btn-presenter"'), 'btn-presenter left the header');

    // the cards that are left live in #panels
    const panelsMarkup = html.slice(panels, mainEnd);
    const panelIds = ['default-presets-grid', 'visual-presets-grid', 'monitor-frame', 'logo-container', 'agenda-list', 'msg-input'];
    assert.deepStrictEqual(panelIds.filter((x) => !panelsMarkup.includes(' id="' + x + '"')), [], 'ids that must sit inside #panels');

    // the old two-column grid and its divider are gone
    assert.ok(!html.includes('id="divider-grid"'), 'divider-grid is removed');
    assert.ok(!html.includes('stp_left_fr'), 'stp_left_fr is no longer read');
    assert.ok(html.includes("getItem('stp_settings_width')"), 'the settings width is still restored');
});

test('updateStrips is defined and called from stateUpdate', () => {
    const script = inlineScript();
    assert.match(script, /function updateStrips\(s\)\s*\{/, 'function updateStrips(s) must exist');
    const start = script.indexOf("socket.on('stateUpdate'");
    assert.ok(start >= 0, 'expected the stateUpdate handler');
    const end = script.indexOf('socket.on(', start + 1);
    const handler = script.slice(start, end);
    assert.match(handler, /updateStrips\(s\);\s*\}\);\s*$/, 'updateStrips(s) must be the last call of the stateUpdate handler');

    // the texts updateStrips writes are translated
    const I18N = i18nTable();
    const missing = [];
    for (const key of ['state_running', 'state_paused', 'state_stopped', 'state_expired']) {
        for (const lang of ['en', 'pt']) {
            if (typeof I18N[lang][key] !== 'string' || I18N[lang][key] === '') missing.push(lang + '.' + key);
        }
    }
    assert.deepStrictEqual(missing, [], 'state badge texts missing from I18N');
});

// --- settings column: four sections, two-level accordion ---

const SETTINGS_SECTIONS = ['main', 'second', 'sync', 'system'];

// where each settings field lives: ids, and for the controls that never had an id, the call of their inline handler
const SECTION_CONTENT = {
    main: {
        ids: [
            'set-font', 'custom-font-row', 'set-font-custom', 'set-seconds', 'set-hours',
            'set-timer-x', 'set-timer-y', 'set-timer-size',
            'set-color-normal', 'set-color-warning', 'set-color-danger', 'set-color-expired',
            'set-warning-thr', 'set-danger-thr', 'set-start-zero', 'set-flash-times',
            'set-audio-end', 'audio-end-input', 'audio-end-name', 'audio-end-status',
            'set-audio-warning', 'audio-warning-input', 'audio-warning-name', 'audio-warning-status',
            'set-audio-danger', 'audio-danger-input', 'audio-danger-name', 'audio-danger-status',
            'set-bg-mode', 'bg-color-row', 'set-bg-color',
            'set-logo-fit',
            'set-caption-font',
            'set-bar-x', 'set-bar-y', 'set-bar-width', 'set-bar-height',
            'set-semaforo-x', 'set-semaforo-y', 'set-semaforo-size',
            'set-clock-x', 'set-clock-y',
            'set-main-name', 'set-main-enabled',
        ],
        calls: ["clearAudio('end')", "clearAudio('warning')", "clearAudio('danger')"],
    },
    second: {
        ids: [
            'set-timer2-seconds', 'set-timer2-hours',
            'set-timer2-x', 'set-timer2-y', 'set-timer2-size',
            'set-timer2-bg', 'set-timer2-color-normal', 'set-timer2-color-warning',
            'set-timer2-color-danger', 'set-timer2-color-expired',
            // phase 6: switch and name, font, background, logo, messages, loading bar, traffic light, clock
            'set-timer2-enabled', 'set-timer2-name',
            'set-timer2-font', 'custom-timer2-font-row', 'set-timer2-font-custom',
            'set-timer2-bg-mode', 'timer2-bg-color-row', 'set-timer2-logo-fit', 'set-timer2-caption-font',
            'set-timer2-bar-x', 'set-timer2-bar-y', 'set-timer2-bar-width', 'set-timer2-bar-height',
            'set-timer2-semaforo-x', 'set-timer2-semaforo-y', 'set-timer2-semaforo-size',
            'set-timer2-clock-x', 'set-timer2-clock-y',
        ],
        calls: [],
    },
    sync: {
        ids: [
            'sync-provider', 'sync-test-result',
            'sync-resolume-fields', 'sync-host', 'sync-port', 'sync-target',
            'sync-pixera-fields', 'sync-pixera-host', 'sync-pixera-port', 'sync-pixera-timeline', 'sync-pixera-framing',
            'sync-http-fields', 'sync-http-url', 'sync-http-path', 'sync-http-duration',
            'sync-osc-fields', 'sync-osc-port', 'sync-osc-address', 'sync-osc-mode', 'sync-duration',
            'set-sync-enabled',
        ],
        calls: ['syncTest()'],
    },
    system: {
        ids: [
            'set-language',
            'set-presenter-display', 'display-hint', 'set-auto-presenter',
            'hotkey-toggle', 'hotkey-reset', 'hotkey-message',
            'set-pin',
            'profile-input',
            'set-webhook', 'set-osc-enabled', 'set-osc-host', 'set-osc-port', 'set-osc-path',
            'set-https',
            'app-version', 'update-status',
        ],
        calls: [
            'exportProfile()', "api('log/clear')", 'checkForUpdates()', 'openTutorial()',
        ],
    },
};

// the markup of one settings section: from its data-sec to the next section (or to the apply bar after the last one)
function sectionMarkup(sec) {
    const next = SETTINGS_SECTIONS[SETTINGS_SECTIONS.indexOf(sec) + 1];
    const start = positionOf('data-sec="' + sec + '"');
    const end = positionOf(next ? 'data-sec="' + next + '"' : '<div class="apply-bar">');
    assert.ok(start < end, 'section ' + sec + ' must come before ' + (next || 'the apply bar'));
    return html.slice(start, end);
}

test('four settings sections in order', () => {
    const found = [];
    const re = /<section class="set-section" data-sec="([^"]+)"/g;
    let m;
    while ((m = re.exec(html))) found.push(m[1]);
    assert.deepStrictEqual(found, SETTINGS_SECTIONS, 'section.set-section data-sec values, in order');

    const aside = positionOf('<aside class="settings-col" id="settings-modal">');
    assert.ok(aside < positionOf('data-sec="main"'), 'the sections sit inside the settings column');
    assert.ok(positionOf('data-sec="system"') < positionOf('</aside>'), 'the sections sit inside the settings column');

    for (const sec of SETTINGS_SECTIONS) {
        const markup = sectionMarkup(sec);
        assert.match(markup, /<button type="button" class="set-section-head" aria-expanded="(true|false)"/,
            'section ' + sec + ' has a button.set-section-head with aria-expanded');
        assert.ok(markup.includes('<div class="set-section-body">'), 'section ' + sec + ' has a .set-section-body');
        // every group title is reachable with the keyboard
        const groups = (markup.match(/<div class="setting-group"/g) || []).length;
        const titles = (markup.match(/<h3 tabindex="0" role="button" aria-expanded="(true|false)"/g) || []).length;
        assert.ok(groups > 0, 'section ' + sec + ' has setting groups');
        assert.strictEqual(titles, groups, 'every group of section ' + sec + ' has a focusable h3 title');
    }
    assert.ok(inlineScript().includes("'stp_settings_section'"), 'the open section is remembered in localStorage');
});

test('each settings field sits in its section', () => {
    for (const sec of SETTINGS_SECTIONS) {
        const markup = sectionMarkup(sec);
        const missingIds = SECTION_CONTENT[sec].ids.filter((x) => !markup.includes(' id="' + x + '"'));
        assert.deepStrictEqual(missingIds, [], 'ids that must sit inside the ' + sec + ' section');
        const missingCalls = SECTION_CONTENT[sec].calls.filter((x) => !markup.includes(x));
        assert.deepStrictEqual(missingCalls, [], 'controls (by inline handler) that must sit inside the ' + sec + ' section');
    }
    // the main section is split by two plain labels: Timer, then Screen elements
    const main = sectionMarkup('main');
    const timerLabel = main.indexOf('data-i18n="set_label_timer"');
    const screenLabel = main.indexOf('data-i18n="set_label_screen"');
    assert.ok(timerLabel >= 0 && screenLabel > timerLabel, 'the two labels of the main section, in order');
    assert.ok(timerLabel < main.indexOf(' id="set-font"'), 'the Timer label heads the timer groups');
    assert.ok(main.indexOf(' id="set-audio-danger"') < screenLabel && screenLabel < main.indexOf(' id="set-bg-mode"'),
        'the Screen elements label sits between Sounds and Background');
});

test('apply bar is last in the settings column', () => {
    const bar = positionOf('<div class="apply-bar">');
    const asideEnd = positionOf('</aside>');
    assert.ok(positionOf('data-sec="system"') < bar && bar < asideEnd, 'the apply bar comes after the last section');
    const tail = html.slice(bar, asideEnd);
    assert.ok(tail.includes(' id="btn-apply-settings"'), 'btn-apply-settings sits in the apply bar');
    assert.ok(tail.includes(' id="apply-status"'), 'apply-status sits in the apply bar');
    assert.ok(tail.includes('onclick="applySettings()"'), 'APPLY still calls applySettings()');
    // phase 3: the change count, the status, then Discard and APPLY side by side; nothing else, and the bar
    // closes right before </aside>
    const rest = tail
        .replace(/<div id="apply-count"[^>]*><\/div>/, '')
        .replace(/<div id="apply-status"[^>]*><\/div>/, '')
        .replace(/<button type="button" id="btn-discard-settings"[^>]*>[^<]*<\/button>/, '')
        .replace(/<button type="button" id="btn-apply-settings"[^>]*>[^<]*<\/button>/, '');
    assert.match(rest, /^<div class="apply-bar">\s*<div class="apply-actions">\s*<\/div>\s*<\/div>\s*$/,
        'the apply bar holds the count, the status and the two buttons, and is the last child');
    assert.ok(tail.indexOf(' id="apply-count"') < tail.indexOf(' id="btn-discard-settings"'), 'the count comes before the buttons');
    assert.ok(tail.indexOf(' id="btn-discard-settings"') < tail.indexOf(' id="btn-apply-settings"'), 'Discard comes before APPLY');
    // the sections scroll in their own box above the bar, so the bar never covers them
    const scroll = positionOf('<div class="settings-scroll">');
    assert.ok(scroll < positionOf('data-sec="main"'), 'the sections sit inside .settings-scroll');
    assert.match(html.slice(positionOf('data-sec="system"'), bar), /<\/section>\s*<\/div>\s*$/, '.settings-scroll closes right before the apply bar');
});

// --- Task 5: lower panels, legacy colours, review findings of Tasks 3-4 ---

function styleSheet() {
    const m = html.match(/<style>([\s\S]*?)<\/style>/);
    assert.ok(m, 'expected a <style> block');
    return m[1];
}

// the declarations of the first CSS rule whose selector list is exactly `selector`
function cssRule(selector) {
    const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = styleSheet().match(new RegExp('(?:^|[}/])\\s*' + esc + '\\s*\\{([^}]*)\\}', 'm'));
    assert.ok(m, 'expected a CSS rule for ' + selector);
    return m[1];
}

function functionBody(name) {
    const src = inlineScript();
    const start = src.indexOf('function ' + name + '(');
    assert.ok(start >= 0, 'expected function ' + name + ' in the script');
    const next = src.indexOf('\n        function ', start + 1);
    return src.slice(start, next < 0 ? src.length : next);
}

test('no hard-coded legacy colours in inline styles', () => {
    const lower = html.toLowerCase();
    const found = ['#334155', '#cbd5e1', '#0f172a', '#1e293b'].filter((c) => lower.includes(c));
    assert.deepStrictEqual(found, [], 'colours of the old theme still in index.html');
});

test('lower panels: three and three, in the order of the plan', () => {
    const start = positionOf('<div class="panels" id="panels">');
    const end = positionOf('</main>');
    const markup = html.slice(start, end);
    const order = ['default-presets-grid', 'agenda-list', 'quick-msgs', 'visual-presets-grid', 'logo-container', 'monitor-frame'];
    const at = order.map((id) => markup.indexOf(' id="' + id + '"'));
    assert.ok(at.every((p) => p >= 0), 'the six panels sit inside #panels');
    assert.deepStrictEqual(at.slice().sort((a, b) => a - b), at,
        'order: Presets, Agenda, Messages, then Visual Presets, Event Logo, Live Monitor');
    assert.strictEqual((markup.match(/<div class="card">/g) || []).length, 6, 'six panels');
    const panels = cssRule('.panels');
    assert.match(panels, /display:\s*flex;/, '.panels is a flex container');
    assert.match(panels, /flex-wrap:\s*wrap;/, '.panels wraps');
    assert.match(panels, /gap:\s*12px;/, '.panels has a 12px gap');
    assert.match(cssRule('.panels > .card'), /flex:\s*1 1 300px;/, 'each panel is flex: 1 1 300px');
    const title = cssRule('.card-header');
    assert.match(title, /font-size:\s*11px;/, 'panel titles are 11px');
    assert.match(title, /text-transform:\s*uppercase;/, 'panel titles are uppercase');
    assert.match(title, /color:\s*var\(--text-dim\);/, 'panel titles use --text-dim');
});

const SYNC_SOURCES = ['resolume', 'pixera', 'http', 'osc'];

const SYNC_FIELD_IDS = [
    'sync-provider', 'sync-host', 'sync-port', 'sync-target',
    'sync-pixera-host', 'sync-pixera-port', 'sync-pixera-timeline', 'sync-pixera-framing',
    'sync-http-url', 'sync-http-path', 'sync-http-duration',
    'sync-osc-port', 'sync-osc-address', 'sync-osc-mode', 'sync-duration',
];

test('sync fields wait for APPLY: no lock, no saving handler, a readable name each (phase 4)', () => {
    const sync = sectionMarkup('sync');
    const I18N = i18nTable();
    for (const p of SYNC_SOURCES) {
        const start = sync.indexOf('data-sync-provider="' + p + '"');
        assert.ok(start >= 0, 'group of source ' + p);
        const next = sync.indexOf('<div class="setting-group"', start);
        const group = sync.slice(start, next < 0 ? sync.length : next);
        const fields = group.match(/<(?:input|select)\b[^>]*>/g) || [];
        assert.ok(fields.length > 0, 'group ' + p + ' has fields');
        assert.deepStrictEqual(fields.filter((f) => /\sdisabled(\s|>)/.test(f)), [], 'fields of group ' + p + ' that are disabled in the markup');
        assert.ok(!/sync_locked_hint|sync-locked-hint/.test(group), 'group ' + p + ' has no locked hint');
    }
    assert.ok(!('sync_locked_hint' in I18N.en) && !('sync_locked_hint' in I18N.pt), 'the locked hint text is gone');
    assert.ok(!/sync-locked-hint/.test(styleSheet()), 'the locked hint style is gone');
    assert.ok(!/saveSyncSettings/.test(html), 'nothing saves a sync field at once any more');
    for (const id of SYNC_FIELD_IDS) {
        const tag = html.match(new RegExp('<(?:input|select)\\b[^>]*\\sid="' + id + '"[^>]*>'));
        assert.ok(tag, id + ' is in the markup');
        const handler = (tag[0].match(/\sonchange="([^"]*)"/) || [])[1];
        assert.ok(handler === 'markSettingsDirty(this)' || handler === 'onSyncProviderChange(this)', id + ' reports a change to APPLY, got ' + handler);
        const label = (tag[0].match(/\sdata-i18n-label="([^"]+)"/) || [])[1];
        assert.ok(label && /\saria-label="[^"]+"/.test(tag[0]), id + ' has a name for the error messages');
        assert.ok(I18N.en[label] && I18N.pt[label] && I18N.pt[label] !== I18N.en[label], id + ' name is translated: ' + label);
    }
    // the groups only show which source the form selects
    const mark = functionBody('markSyncActiveGroup');
    assert.ok(!/disabled/.test(mark), 'markSyncActiveGroup locks nothing');
    assert.match(mark, /is-active/, 'markSyncActiveGroup moves the active tag');
    const change = functionBody('onSyncProviderChange');
    assert.match(change, /markSyncActiveGroup\(/, 'a change of source updates the tag');
    assert.match(change, /clearSyncTestResult\(\)/, 'and clears the test result');
    assert.ok(!/fetchApi/.test(change), 'and sends nothing');
    assert.match(functionBody('refreshSettingsPending'), /markSyncActiveGroup\(document\.getElementById\('sync-provider'\)\.value\)/, 'the tag follows the form on every refresh');
});

test('sync form fields are written by the settings form only', () => {
    const populate = functionBody('populateSyncSettings');
    assert.ok(!/sync-(provider|host|port|target|pixera|http|osc|duration)/.test(populate), 'populateSyncSettings no longer writes the config fields');
    assert.match(populate, /updateSyncFollowButton/, 'FOLLOW still follows the server');
    assert.doesNotMatch(populate, /Display/, 'the sync display select is gone: the strip has the Output row (phase 5)');
    assert.ok(!/function populateSyncTargets/.test(html), 'the targets are not rebuilt from the applied settings');
    // the select has its options once, so writeSettingsForm can set its value
    const sync = sectionMarkup('sync');
    assert.match(sync, /<select id="sync-target"[^>]*><\/select>/, 'the options are not in the markup');
    const build = functionBody('buildSyncTargets');
    assert.match(build, /i <= 40/, 'columns 1 to 40');
    assert.match(build, /value="selected"/, 'and the selected clip');
    assert.ok(!/currentSettings/.test(build), 'built without the settings');
    assert.strictEqual((inlineScript().match(/\n\s*buildSyncTargets\(\);/g) || []).length, 1, 'built once, at start');
});

test('timer and section names in EN and PT (finding B)', () => {
    const I18N = i18nTable();
    const names = {
        strip_main: ['Main Timer', 'Timer Principal'],
        second_timer: ['Second Timer', 'Timer Secundário'],
        strip_sync: ['External Sync', 'Sync Externo'],
        set_sec_system: ['System', 'Sistema']
    };
    for (const key of Object.keys(names)) {
        assert.strictEqual(I18N.en[key], names[key][0], 'I18N.en.' + key);
        assert.strictEqual(I18N.pt[key], names[key][1], 'I18N.pt.' + key);
    }
    const ptValues = Object.keys(I18N.pt).map((k) => I18N.pt[k]);
    for (const name of ['Timer Principal', 'Timer Secundário', 'Sync Externo', 'Sistema']) {
        assert.ok(ptValues.includes(name), '"' + name + '" is in I18N.pt');
    }
    assert.deepStrictEqual(ptValues.filter((v) => /Segundo Timer/.test(v)), [], 'no PT text still says "Segundo Timer"');
    // strips and settings section heads take their names from these keys
    const stripKeys = { 'strip-main': 'strip_main', 'strip-timer2': 'second_timer', 'strip-sync': 'strip_sync' };
    for (const id of Object.keys(stripKeys)) {
        assert.ok(stripMarkup(id).includes('<h2 class="strip-name" data-i18n="' + stripKeys[id] + '">'), 'name of ' + id);
    }
    const secKeys = { main: 'strip_main', second: 'second_timer', sync: 'strip_sync', system: 'set_sec_system' };
    for (const sec of Object.keys(secKeys)) {
        assert.ok(sectionMarkup(sec).includes('<span class="set-section-name" data-i18n="' + secKeys[sec] + '">'),
            'name of section ' + sec);
    }
});

test('indicator chips carry only their name (finding C)', () => {
    const I18N = i18nTable();
    const chips = {
        'btn-bar': ['ind_bar', 'Loading bar', 'Loading bar'],
        'btn-semaforo': ['ind_semaforo', 'Semáforo', 'Semáforo'],
        'btn-clock': ['ind_clock', 'Clock', 'Relógio'],
        'btn-flash': ['ind_flash', 'Flash', 'Flash']
    };
    const strip = stripMarkup('strip-main');
    for (const id of Object.keys(chips)) {
        const key = chips[id][0];
        const tag = strip.match(new RegExp('<button id="' + id + '"[^>]*>([^<]*)</button>'));
        assert.ok(tag, id + ' is a button of strip-main');
        assert.ok(tag[0].includes('class="chip-toggle"') && tag[0].includes('aria-pressed="false"'), id + ' is a chip toggle with aria-pressed');
        assert.ok(tag[0].includes('data-i18n="' + key + '"'), id + ' takes its label from ' + key);
        assert.strictEqual(tag[1], chips[id][1], 'label of ' + id + ' in the markup');
        assert.strictEqual(I18N.en[key], chips[id][1], 'I18N.en.' + key);
        assert.strictEqual(I18N.pt[key], chips[id][2], 'I18N.pt.' + key);
    }
    // the state is in aria-pressed; the script no longer writes ": ON" / ": OFF" into these four
    for (const fn of ['updateIndicatorButtons', 'updateClockButton', 'updateFlashButton']) {
        const body = functionBody(fn);
        assert.match(body, /setAttribute\('aria-pressed'/, fn + ' sets aria-pressed');
        assert.doesNotMatch(body, /textContent/, fn + ' does not rewrite the label');
    }
});

test('live monitor time scales with its panel (finding D)', () => {
    assert.match(cssRule('.monitor-preview'), /container-type:\s*inline-size;/, '.monitor-preview is a size container');
    const time = cssRule('.monitor-time');
    assert.doesNotMatch(time, /font-size:[^;]*vw/, '.monitor-time is not sized by the window width');
    assert.match(time, /font-size:[^;]*cqw/, '.monitor-time is sized by the panel width');
    assert.match(time, /white-space:\s*nowrap;/, '.monitor-time stays on one line');
    // fonts and formats of any width: the script shrinks the time until it fits the frame
    assert.match(functionBody('fitMonitorTime'), /scrollWidth/, 'fitMonitorTime measures the time');
    const script = inlineScript();
    const start = script.indexOf("socket.on('stateUpdate'");
    const handler = script.slice(start, script.indexOf('socket.on(', start + 1));
    assert.match(pageFunctionSource('renderMonitor'), /fitMonitorTime\(\);/, 'the time is fitted on each state update (renderMonitor)');
    assert.match(script, /ResizeObserver\(fitMonitorTime\)/, 'the time is fitted again when the panel changes width');
});

test('APPLY takes the width Discard leaves in the apply bar (finding E)', () => {
    const bar = cssRule('.apply-bar');
    assert.match(bar, /flex-direction:\s*column;/, 'count, status and buttons are stacked');
    assert.match(bar, /align-items:\s*stretch;/, 'children take the full width');
    // phase 3: Discard sits to the left of APPLY; APPLY is the wider of the two
    assert.match(cssRule('.apply-actions'), /display:\s*flex;/, 'the two buttons share one row');
    assert.match(cssRule('.apply-actions .btn-ghost'), /flex:\s*none;/, 'Discard keeps the width of its text');
    assert.match(cssRule('.apply-actions .btn-primary'), /flex:\s*1 1 auto;/, 'APPLY takes the rest of the row');
});

// --- final review: fixes for the operator window ---

// the source of one top-level function of the page script (braces are counted, so keep such functions free of braces in strings)
function pageFunctionSource(name) {
    const src = inlineScript();
    const start = src.indexOf('\n        function ' + name + '(');
    assert.ok(start >= 0, 'expected a top-level function ' + name + ' in the script');
    let depth = 0;
    for (let i = src.indexOf('{', start); i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
    }
    assert.fail('function ' + name + ' is not closed');
}

// runs the named pure functions of the page script outside the browser
function pageFunctions(...names) {
    const code = names.map(pageFunctionSource).join('\n');
    return new Function(code + '\nreturn { ' + names.join(', ') + ' };')();
}

function mainState(over) {
    return Object.assign({
        mode: 'countdown', isRunning: false, alertLevel: 'normal',
        timeLeft: 600, initialTime: 600, countupTime: 0, activeTime: 600,
        agendaActive: false, agendaTimeLeft: 0, agendaTotal: 0,
    }, over);
}

test('main strip shows the agenda session in agenda mode (review 1)', () => {
    const { mainStripView } = pageFunctions('stripBadgeKey', 'mainStripView');

    const down = mainStripView(mainState({ isRunning: true, timeLeft: 540, activeTime: 540 }));
    assert.deepStrictEqual([down.clock, down.time, down.total, down.sub, down.badge], ['time', 540, 600, 600, 'running'], 'countdown');

    const up = mainStripView(mainState({ mode: 'countup', isRunning: true, countupTime: 75, activeTime: 75 }));
    assert.deepStrictEqual([up.clock, up.time, up.total, up.sub, up.badge], ['time', 75, 0, null, 'running'], 'count-up');

    // the main clock stays at 00:10:00 (activeTime) while the session counts down
    const session = { mode: 'agenda', agendaActive: true, agendaTimeLeft: 1795, agendaTotal: 1800 };
    const running = mainStripView(mainState(Object.assign({ isRunning: true }, session)));
    assert.deepStrictEqual([running.clock, running.time, running.total, running.sub, running.badge],
        ['time', 1795, 1800, 1800, 'running'], 'agenda session running');
    const held = mainStripView(mainState(Object.assign({ isRunning: false }, session)));
    assert.deepStrictEqual([held.time, held.total, held.badge], [1795, 1800, 'paused'], 'agenda session paused');

    // agenda mode picked with no session started, or a session that ended with auto-next off
    const idle = mainStripView(mainState({ mode: 'agenda' }));
    assert.deepStrictEqual([idle.time, idle.total, idle.sub, idle.badge], [0, 0, null, 'stopped'], 'agenda mode, no session');
    const ended = mainStripView(mainState({ mode: 'agenda', agendaActive: true, agendaTimeLeft: 0, agendaTotal: 1800 }));
    assert.deepStrictEqual([ended.time, ended.badge], [0, 'stopped'], 'agenda session ended');

    assert.strictEqual(mainStripView(mainState({ mode: 'timeofday' })).clock, 'timeofday', 'time of day shows the clock');

    const body = pageFunctionSource('updateStrips');
    assert.match(body, /mainStripView\(s\)/, 'updateStrips draws what mainStripView decides');
    assert.doesNotMatch(body, /formatTimeDisplay\(cfg, s\.activeTime\)/, 'the strip time is not always activeTime');
});

test('a timer that is not running is STOPPED whatever its time (review 2)', () => {
    const { stripBadgeKey, mainStripView } = pageFunctions('stripBadgeKey', 'mainStripView');
    const badge = (over) => mainStripView(mainState(over)).badge;

    assert.strictEqual(badge({}), 'stopped', 'never started');
    assert.strictEqual(badge({ timeLeft: 660, activeTime: 660 }), 'stopped', 'never started, +1 MIN');
    assert.strictEqual(badge({ timeLeft: 540, activeTime: 540 }), 'stopped', 'never started, -1 MIN');
    assert.strictEqual(badge({ mode: 'countup', countupTime: 60, activeTime: 60 }), 'stopped', 'count-up never started, +1 MIN');
    assert.strictEqual(badge({ isRunning: true, timeLeft: 660, activeTime: 660 }), 'running', 'running');
    assert.strictEqual(badge({ mode: 'countup', isRunning: true }), 'running', 'count-up running at zero');
    assert.strictEqual(badge({ timeLeft: 0, activeTime: 0, alertLevel: 'expired' }), 'expired', 'stopped at zero');
    assert.strictEqual(badge({ isRunning: true, timeLeft: -5, activeTime: -5, alertLevel: 'expired' }), 'expired', 'running past zero');

    // second timer: same rule, and nothing in its state says "held"
    assert.strictEqual(stripBadgeKey(false, 'normal', false), 'stopped');
    assert.strictEqual(stripBadgeKey(true, 'normal', false), 'running');
    assert.strictEqual(stripBadgeKey(false, 'expired', false), 'expired');

    const body = pageFunctionSource('updateStrips');
    assert.doesNotMatch(body, /!==\s*\w+\.initialTime/, 'no badge is decided by comparing the time with the initial time');
    assert.doesNotMatch(body, /countupTime\s*>\s*0/, 'no badge is decided by the count-up time');
    assert.strictEqual((body.match(/stripBadgeKey\(/g) || []).length, 1, 'the second timer badge uses stripBadgeKey');
});

test('settings column sticks and scrolls on its own; APPLY is pinned below it (review 3)', () => {
    // side by side: the column sticks to the top of the window and is never taller than it
    const col = cssRule('.settings-col');
    assert.match(col, /position:\s*sticky;\s*top:\s*16px;/, '.settings-col is sticky');
    assert.match(col, /max-height:\s*calc\(100vh - 32px - var\(--settings-above, 0px\)\);/, '.settings-col is at most the window height minus its margins');
    assert.match(col, /display:\s*flex;\s*flex-direction:\s*column;/, '.settings-col is a flex column');
    // the sections scroll inside it; the wheel does not carry on to the page
    const scroll = cssRule('.settings-scroll');
    assert.match(scroll, /flex:\s*1 1 auto;\s*min-height:\s*0;/, '.settings-scroll takes the height that is left');
    assert.match(scroll, /overflow-y:\s*auto;/, '.settings-scroll scrolls');
    assert.match(scroll, /overscroll-behavior:\s*contain;/, 'scrolling the settings does not scroll the page');
    // APPLY is the part of the column that does not scroll: pinned by the layout, covering nothing
    const bar = cssRule('.apply-bar');
    assert.doesNotMatch(bar, /position:\s*sticky/, '.apply-bar is not sticky');
    assert.match(bar, /flex:\s*none;/, '.apply-bar keeps its height');
    // stacked below the main area: normal flow, no height limit, no inner scroll
    const stacked = cssRule('.app-body.is-stacked .settings-col');
    assert.match(stacked, /position:\s*static;/, 'stacked: the column is in the normal flow');
    assert.match(stacked, /max-height:\s*none;/, 'stacked: no height limit');
    assert.match(cssRule('.app-body.is-stacked .settings-scroll'), /overflow-y:\s*visible;/, 'stacked: no inner scroll');
    // the script tells the CSS how much of the window the header takes
    assert.match(inlineScript(), /setProperty\('--settings-above'/, 'the script sets --settings-above');
});

test('the applied settings width leaves the main area its minimum (review 4)', () => {
    const { settingsColumnLayout } = pageFunctions('settingsColumnLayout');
    const PAD = 40; // .app-body has 20px of padding on each side
    const GAP = 16;

    // a width saved by v3.0.1 (up to 640) in a 1200px window: reduced so the main area keeps 520px
    const wide = settingsColumnLayout('640', 1200 - PAD);
    assert.strictEqual(wide.stacked, false, '1200px is side by side');
    assert.ok(wide.width < 640, '640 is reduced at 1200px');
    assert.strictEqual(1200 - PAD - GAP - wide.width, 520, 'the main area keeps 520px');

    assert.deepStrictEqual(settingsColumnLayout('360', 1440 - PAD), { width: 360, stacked: false }, '360 fits at 1440px');
    assert.deepStrictEqual(settingsColumnLayout('640', 1440 - PAD), { width: 640, stacked: false }, '640 fits at 1440px');
    // side by side as long as the minimum width (300) fits next to the main area
    assert.deepStrictEqual(settingsColumnLayout('640', 520 + GAP + 300), { width: 300, stacked: false }, 'narrowest side by side');
    assert.deepStrictEqual(settingsColumnLayout('640', 520 + GAP + 299), { width: 640, stacked: true }, 'one pixel less: stacked');
    assert.deepStrictEqual(settingsColumnLayout('640', 800 - PAD), { width: 640, stacked: true }, '800px: stacked, the saved width is kept');
    // values outside 300-640 and values that are not numbers
    assert.strictEqual(settingsColumnLayout('2000', 1920 - PAD).width, 640);
    assert.strictEqual(settingsColumnLayout('10', 1440 - PAD).width, 300);
    assert.strictEqual(settingsColumnLayout(null, 1440 - PAD).width, 360);
    assert.strictEqual(settingsColumnLayout('abc"', 1440 - PAD).width, 360);

    const script = inlineScript();
    assert.match(script, /window\.addEventListener\('resize', applySettingsLayout\)/, 'the width is clamped again when the window changes size');
    assert.strictEqual((script.match(/setItem\('stp_settings_width'/g) || []).length, 1, 'only a drag of the divider stores a width');
    // side by side never wraps on its own: the script decides when the column goes below
    assert.match(cssRule('.app-body'), /flex-wrap:\s*nowrap;/, '.app-body does not wrap by itself');
    assert.match(cssRule('.app-body.is-stacked'), /flex-wrap:\s*wrap;/, '.app-body.is-stacked wraps');
});

test('an unknown saved settings section falls back to main (review 5)', () => {
    const { settingsSectionKey } = pageFunctions('settingsSectionKey');
    for (const key of SETTINGS_SECTIONS) assert.strictEqual(settingsSectionKey(key), key);
    for (const bad of [null, undefined, '', 'x"]', "main'", 'Main', ' main', 'constructor', '__proto__', 'length', '0', 'main,second']) {
        assert.strictEqual(settingsSectionKey(bad), 'main', JSON.stringify(bad) + ' must open main');
    }
    const script = inlineScript();
    assert.match(script, /openSection\(settingsSectionKey\(saved\)\)/, 'the saved value goes through settingsSectionKey');
    assert.doesNotMatch(script, /data-sec="' \+ saved/, 'no selector is built from the saved value');
});

// --- phase 3, task 2: pending changes, apply only what changed, discard ---

const { SETTINGS_SCHEMA } = require('../lib/settings-schema');

const SETTINGS_HELPERS = [
    'sameSettingValue', 'parseSettingsField', 'diffSettings', 'mergeRemoteSettings',
    'settingsBaselineFrom', 'touchedSettingKeys', 'settingsFormValues', 'changesLabelKey', 'presetPatch',
    'syncTestPatch', 'syncTestPlan',
];

// SETTINGS_FIELDS and the pure settings helpers of the page script, run outside the browser
function settingsHelpers() {
    const fields = inlineScript().match(/\n        var SETTINGS_FIELDS = (\[[\s\S]*?\n        \]);/);
    assert.ok(fields, 'expected a top-level "var SETTINGS_FIELDS = [...];" in the script');
    const code = 'var SETTINGS_FIELDS = ' + fields[1] + ';\n' + SETTINGS_HELPERS.map(pageFunctionSource).join('\n');
    return new Function(code + '\nreturn { SETTINGS_FIELDS, ' + SETTINGS_HELPERS.join(', ') + ' };')();
}

function fieldById(fields, id) {
    const field = fields.find((f) => f.id === id);
    assert.ok(field, 'expected a SETTINGS_FIELDS record for ' + id);
    return field;
}

// what the form holds when every field shows the server defaults: field id -> text or boolean
function rawFormFor(h, baseline) {
    const raw = {};
    for (const f of h.SETTINGS_FIELDS) {
        const v = baseline[f.key];
        if (f.part) raw[f.id] = v[f.part];
        else if (f.kind === 'checkbox') raw[f.id] = v === true;
        else if (f.replaces) raw[f.id] = '';
        else raw[f.id] = v === null ? '' : String(v);
    }
    return raw;
}

// the settings a fresh server answers with (the defaults of server.js, as the page receives them)
function serverDefaults() {
    const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8').replace(/\r\n/g, '\n');
    const m = src.match(/\nlet settings = (\{[\s\S]*?\n\});/);
    assert.ok(m, 'expected "let settings = {...};" in server.js');
    const out = new Function('return ' + m[1] + ';')();
    delete out.apiPin;
    out.apiPinEnabled = false;
    return out;
}

test('parseSettingsField accepts 0 and rejects empty, text and out-of-range numbers', () => {
    const { SETTINGS_FIELDS, parseSettingsField } = settingsHelpers();
    const timerX = fieldById(SETTINGS_FIELDS, 'set-timer-x');
    assert.deepStrictEqual(parseSettingsField(timerX, '0'), { ok: true, value: 0 }, '0 is a value, not "no value"');
    assert.deepStrictEqual(parseSettingsField(timerX, '100'), { ok: true, value: 100 });
    assert.deepStrictEqual(parseSettingsField(timerX, ' 37 '), { ok: true, value: 37 });
    assert.deepStrictEqual(parseSettingsField(timerX, '12.5'), { ok: true, value: 12.5 });
    for (const bad of ['', '   ', 'abc', '5x', '1e3', '--1', '101', '-1', '100.5', 'NaN', 'Infinity']) {
        const out = parseSettingsField(timerX, bad);
        assert.strictEqual(out.ok, false, JSON.stringify(bad) + ' must be refused');
        assert.strictEqual(typeof out.error, 'string', 'a refusal says why');
        assert.ok(!('value' in out), 'a refusal carries no value');
    }
    assert.strictEqual(parseSettingsField(timerX, '').error, 'empty');
    assert.strictEqual(parseSettingsField(timerX, 'abc').error, 'not_a_number');
    assert.strictEqual(parseSettingsField(timerX, '101').error, 'out_of_range');

    // the limits of each field, not one rule for all
    const warning = fieldById(SETTINGS_FIELDS, 'set-warning-thr');
    assert.strictEqual(parseSettingsField(warning, '3').ok, false, 'the warning threshold starts at 5');
    assert.deepStrictEqual(parseSettingsField(warning, '5'), { ok: true, value: 5 });
    const port = fieldById(SETTINGS_FIELDS, 'set-osc-port');
    assert.strictEqual(parseSettingsField(port, '9000.5').error, 'not_integer');
    assert.strictEqual(parseSettingsField(port, '0').ok, false, 'port 0 is out of range');
    assert.deepStrictEqual(parseSettingsField(port, '65535'), { ok: true, value: 65535 });

    // the other kinds
    assert.deepStrictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-seconds'), false), { ok: true, value: false });
    assert.deepStrictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-seconds'), true), { ok: true, value: true });
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-seconds'), 'true').ok, false);
    assert.deepStrictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-color-normal'), '#10B981'), { ok: true, value: '#10B981' });
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-color-normal'), 'red').ok, false);
    assert.deepStrictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-webhook'), '  http://x/y '), { ok: true, value: 'http://x/y' });
    assert.deepStrictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-webhook'), ''), { ok: true, value: '' }, 'an empty text is a value');
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-font-custom'), ' ').error, 'empty', 'the custom font cannot be empty');
    assert.deepStrictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'set-language'), 'pt'), { ok: true, value: 'pt' });
    // a select whose options are numbers on the server gives numbers
    const flash = fieldById(SETTINGS_FIELDS, 'set-flash-times');
    assert.deepStrictEqual(parseSettingsField(flash, '6'), { ok: true, value: 6 });
    assert.deepStrictEqual(parseSettingsField(flash, 'infinite'), { ok: true, value: 'infinite' });
    assert.strictEqual(parseSettingsField(flash, '7').ok, false);
    // the display select: no display is null, a display is its numeric id
    const display = fieldById(SETTINGS_FIELDS, 'set-presenter-display');
    assert.deepStrictEqual(parseSettingsField(display, ''), { ok: true, value: null });
    assert.deepStrictEqual(parseSettingsField(display, '2528732444'), { ok: true, value: 2528732444 });
});

test('diffSettings returns only changed keys', () => {
    const { diffSettings } = settingsHelpers();
    const base = { timerX: 50, timerY: 46, showHours: true, colorNormal: '#10b981', webhookUrl: '',
        presenterDisplayId: null, hotkeys: { toggle: 'Space', reset: 'KeyR', message: 'KeyM' } };
    const same = JSON.parse(JSON.stringify(base));
    assert.deepStrictEqual(diffSettings(base, same), {}, 'an untouched form has nothing to send');
    // 50 -> 0: the value the old form could not send
    assert.deepStrictEqual(diffSettings(base, Object.assign({}, same, { timerX: 0 })), { timerX: 0 });
    assert.deepStrictEqual(diffSettings(base, Object.assign({}, same, { showHours: false, webhookUrl: 'http://x' })),
        { showHours: false, webhookUrl: 'http://x' });
    assert.deepStrictEqual(diffSettings(base, Object.assign({}, same, { presenterDisplayId: 7 })), { presenterDisplayId: 7 });
    assert.deepStrictEqual(diffSettings(Object.assign({}, base, { presenterDisplayId: 7 }), same), { presenterDisplayId: null });
    // an object value is compared by content and sent whole
    const keys = { toggle: 'Space', reset: 'KeyT', message: 'KeyM' };
    assert.deepStrictEqual(diffSettings(base, Object.assign({}, same, { hotkeys: keys })), { hotkeys: keys });
    // no loose equality: the number 0 and the text '0', or 0 and false, are different values
    assert.deepStrictEqual(diffSettings({ a: 0, b: 0 }, { a: '0', b: false }), { a: '0', b: false });
    // a key the baseline does not have yet is a change
    assert.deepStrictEqual(diffSettings({}, { timerX: 0 }), { timerX: 0 });
    assert.deepStrictEqual(base, same, 'the baseline is not modified');
});

test('mergeRemoteSettings keeps touched fields and refreshes the rest', () => {
    const { mergeRemoteSettings, diffSettings } = settingsHelpers();
    // this station changed timerX to 10 and has not applied yet; another station applies timerY 80 and showHours false
    const baseline = { timerX: 50, timerY: 46, showHours: true };
    const form = { timerX: 10, timerY: 46, showHours: true };
    const remote = { timerX: 50, timerY: 80, showHours: false };
    const merged = mergeRemoteSettings(baseline, form, ['timerX'], remote);
    assert.deepStrictEqual(merged.baseline, remote, 'the baseline is what the server holds now');
    assert.deepStrictEqual(merged.formValues, { timerX: 10, timerY: 80, showHours: false },
        'the touched field keeps the operator value, the others follow the server');
    // Review Focus 1: APPLY then sends only what this operator changed
    assert.deepStrictEqual(diffSettings(merged.baseline, merged.formValues), { timerX: 10 });

    // the other station changed the same field: the operator value stays and is still pending
    const clash = mergeRemoteSettings(baseline, form, ['timerX'], { timerX: 70, timerY: 46, showHours: true });
    assert.strictEqual(clash.formValues.timerX, 10);
    assert.deepStrictEqual(diffSettings(clash.baseline, clash.formValues), { timerX: 10 });
    // ... and to the very same value: nothing is pending any more
    const agree = mergeRemoteSettings(baseline, form, ['timerX'], { timerX: 10, timerY: 46, showHours: true });
    assert.deepStrictEqual(diffSettings(agree.baseline, agree.formValues), {});

    // a field the operator went through and left at the applied value is not a change: it follows the server
    const back = mergeRemoteSettings(baseline, { timerX: 50, timerY: 46, showHours: true }, ['timerX'],
        { timerX: 70, timerY: 46, showHours: true });
    assert.strictEqual(back.formValues.timerX, 70);

    // nothing touched: the form is the server
    const idle = mergeRemoteSettings(baseline, baseline, [], remote);
    assert.deepStrictEqual(idle.formValues, remote);
    // the inputs are not modified, and the results do not share objects with them
    assert.deepStrictEqual(baseline, { timerX: 50, timerY: 46, showHours: true });
    assert.deepStrictEqual(form, { timerX: 10, timerY: 46, showHours: true });
    assert.notStrictEqual(merged.baseline, remote);
});

test('every settings field in the form is listed in SETTINGS_FIELDS', () => {
    const { SETTINGS_FIELDS } = settingsHelpers();
    const kinds = ['number', 'checkbox', 'select', 'color', 'text'];
    const listed = SETTINGS_FIELDS.map((f) => f.id);
    assert.strictEqual(new Set(listed).size, listed.length, 'one record per field id');
    for (const f of SETTINGS_FIELDS) {
        assert.ok(kinds.includes(f.kind), f.id + ' has a known kind');
        assert.strictEqual(typeof f.key, 'string', f.id + ' names its setting');
    }
    // every set-* and hotkey-* id of the sections that go through APPLY, except the PIN (handled apart)
    const inForm = [];
    for (const sec of ['main', 'second', 'sync', 'system']) {
        const re = /\sid="((?:set|hotkey)-[^"]+)"/g;
        const markup = sectionMarkup(sec);
        let m;
        while ((m = re.exec(markup))) if (m[1] !== 'set-pin') inForm.push(m[1]);
    }
    assert.ok(inForm.length >= 50, 'expected the settings fields in the markup, found ' + inForm.length);
    assert.deepStrictEqual(inForm.filter((id) => !listed.includes(id)), [], 'fields of the form without a SETTINGS_FIELDS record');
    assert.deepStrictEqual(listed.filter((id) => !inForm.includes(id) && !SYNC_FIELD_IDS.includes(id)), [], 'SETTINGS_FIELDS records without a field in the form');
    // the External Sync fields are in it (phase 4); the PIN is handled apart
    const sync = sectionMarkup('sync');
    const syncInForm = (sync.match(/<(?:input|select)\b[^>]*\sid="sync-[^"]+"[^>]*>/g) || [])
        .map((tag) => tag.match(/\sid="([^"]+)"/)[1]).filter((id) => id !== 'sync-display');
    assert.deepStrictEqual(syncInForm.slice().sort(), SYNC_FIELD_IDS.slice().sort(), 'the sync section holds the 15 fields and the display select');
    assert.deepStrictEqual(SYNC_FIELD_IDS.filter((id) => !listed.includes(id)), [], 'every sync field has a SETTINGS_FIELDS record');
    assert.ok(!listed.includes('sync-display'), 'the display select and FOLLOW stay immediate');
    assert.ok(!SETTINGS_FIELDS.some((f) => f.key === 'apiPin' || f.key === 'syncFollow'), 'no PIN and no FOLLOW in SETTINGS_FIELDS');
    // the kind matches the control
    for (const f of SETTINGS_FIELDS) {
        const tag = html.match(new RegExp('<(input|select)\\b[^>]*\\sid="' + f.id + '"[^>]*>'));
        assert.ok(tag, f.id + ' is an input or a select');
        const type = (tag[0].match(/\stype="([^"]+)"/) || [])[1];
        const kind = tag[1] === 'select' ? 'select' : (type === 'password' ? 'text' : type);
        assert.strictEqual(f.kind, kind, 'kind of ' + f.id);
    }
});

test('SETTINGS_FIELDS follows the rules of the server', () => {
    const { SETTINGS_FIELDS } = settingsHelpers();
    for (const f of SETTINGS_FIELDS) {
        const rule = SETTINGS_SCHEMA[f.key];
        assert.ok(rule, f.id + ': the server knows the setting ' + f.key);
        if (f.kind === 'number') {
            assert.strictEqual(rule.type, 'number', f.key + ' is a number on the server');
            assert.strictEqual(f.min, rule.min, 'min of ' + f.id);
            assert.strictEqual(f.max, rule.max, 'max of ' + f.id);
            assert.strictEqual(f.integer === true, rule.integer === true, 'integer of ' + f.id);
            // the limits written in the markup do not contradict the ones that are checked
            const tag = html.match(new RegExp('<input\\b[^>]*\\sid="' + f.id + '"[^>]*>'))[0];
            const min = (tag.match(/\smin="([^"]+)"/) || [])[1];
            const max = (tag.match(/\smax="([^"]+)"/) || [])[1];
            if (min !== undefined) assert.strictEqual(Number(min), f.min, 'min attribute of ' + f.id);
            if (max !== undefined) assert.strictEqual(Number(max), f.max, 'max attribute of ' + f.id);
        }
        if (f.maxLength !== undefined) assert.strictEqual(f.maxLength, rule.maxLength, 'maxLength of ' + f.id);
        if (/^sync/.test(f.key) && rule.type === 'string') assert.strictEqual(f.maxLength, rule.maxLength, f.id + ' mirrors the text limit');
        if (/^sync/.test(f.key) && rule.type === 'enum') assert.deepStrictEqual(f.values, rule.values, f.id + ' lists the options of the server');
        if (f.kind === 'checkbox') assert.strictEqual(rule.type, 'boolean', f.key + ' is true/false on the server');
        if (f.kind === 'color') assert.strictEqual(rule.type, 'color', f.key + ' is a colour on the server');
        if (f.values) assert.deepStrictEqual(f.values, rule.values, 'options of ' + f.id);
        if (f.part) assert.strictEqual(rule.type, 'object', f.key + ' is an object on the server');
    }
});

test('the form filled with the server defaults has nothing to apply', () => {
    const h = settingsHelpers();
    const baseline = h.settingsBaselineFrom(serverDefaults());
    const keys = [...new Set(h.SETTINGS_FIELDS.map((f) => f.key))];
    assert.deepStrictEqual(Object.keys(baseline).sort(), keys.sort(), 'the baseline has the settings of the form and nothing else');
    assert.strictEqual(baseline.timerX, 50);
    // a server that never stored shortcuts: the ones the page uses
    assert.deepStrictEqual(baseline.hotkeys, { toggle: 'Space', reset: 'KeyR', message: 'KeyM' });
    assert.deepStrictEqual(h.settingsBaselineFrom(Object.assign(serverDefaults(), { hotkeys: { toggle: 'KeyG' } })).hotkeys,
        { toggle: 'KeyG', reset: '', message: '' }, 'stored shortcuts are taken as they are');

    // even with every field marked as touched, reading the form back gives the baseline
    const raw = rawFormFor(h, baseline);
    const form = h.settingsFormValues(baseline, raw, keys);
    assert.deepStrictEqual(form.errors, []);
    assert.deepStrictEqual(h.diffSettings(baseline, form.values), {});
});

test('only the fields the operator changed are checked and sent', () => {
    const h = settingsHelpers();
    // an old settings file: a warning threshold below today's minimum of 5
    const baseline = h.settingsBaselineFrom(Object.assign(serverDefaults(), { warningThreshold: 3 }));
    const raw = rawFormFor(h, baseline);
    assert.strictEqual(raw['set-warning-thr'], '3');

    // the operator changes another field: the old value neither blocks APPLY nor travels with it
    raw['set-timer-x'] = '0';
    let form = h.settingsFormValues(baseline, raw, ['timerX']);
    assert.deepStrictEqual(form.errors, [], 'an untouched field is not checked');
    assert.deepStrictEqual(h.diffSettings(baseline, form.values), { timerX: 0 });

    // once the operator edits that field it is checked like any other
    raw['set-warning-thr'] = '2';
    form = h.settingsFormValues(baseline, raw, ['timerX', 'warningThreshold']);
    assert.deepStrictEqual(form.errors, [{ id: 'set-warning-thr', key: 'warningThreshold', error: 'out_of_range' }]);
    // ... but typing the saved value back is not a change, so it is left alone again
    raw['set-warning-thr'] = '3';
    form = h.settingsFormValues(baseline, raw, ['timerX', 'warningThreshold']);
    assert.deepStrictEqual(form.errors, [], 'the saved value typed back is not checked');
    assert.deepStrictEqual(h.diffSettings(baseline, form.values), { timerX: 0 });
    raw['set-warning-thr'] = '4';
    assert.strictEqual(h.settingsFormValues(baseline, raw, ['warningThreshold']).errors.length, 1);
    raw['set-warning-thr'] = '60';
    form = h.settingsFormValues(baseline, raw, ['timerX', 'warningThreshold']);
    assert.deepStrictEqual(form.errors, []);
    assert.deepStrictEqual(h.diffSettings(baseline, form.values), { timerX: 0, warningThreshold: 60 });

    // Review Focus 2: an empty number field is an error that names the field, never a default value
    raw['set-timer-y'] = '';
    form = h.settingsFormValues(baseline, raw, ['timerY']);
    assert.deepStrictEqual(form.errors, [{ id: 'set-timer-y', key: 'timerY', error: 'empty' }]);
    assert.strictEqual(form.values.timerY, 46, 'the value of an invalid field is not replaced');
});

test('settingsFormValues puts together the settings made of several fields', () => {
    const h = settingsHelpers();
    const baseline = h.settingsBaselineFrom(serverDefaults());
    const read = (raw, touched) => {
        const form = h.settingsFormValues(baseline, raw, h.touchedSettingKeys(touched, raw));
        return { errors: form.errors, patch: h.diffSettings(baseline, form.values) };
    };

    // font: the select, or the custom text when the select says "custom"
    let raw = rawFormFor(h, baseline);
    raw['set-font'] = 'Arial, sans-serif';
    assert.deepStrictEqual(read(raw, ['fontFamily']), { errors: [], patch: { fontFamily: 'Arial, sans-serif' } });
    raw['set-font'] = 'custom';
    raw['set-font-custom'] = " 'DIN', sans-serif ";
    assert.deepStrictEqual(read(raw, ['fontFamily']), { errors: [], patch: { fontFamily: "'DIN', sans-serif" } });
    raw['set-font-custom'] = '';
    assert.deepStrictEqual(read(raw, ['fontFamily']),
        { errors: [{ id: 'set-font-custom', key: 'fontFamily', error: 'empty' }], patch: {} }, 'no silent fallback font');

    // message font "same as the timer": follows the timer font, also when only the timer font changes
    raw = rawFormFor(h, baseline);
    raw['set-caption-font'] = 'same';
    assert.deepStrictEqual(read(raw, ['captionFont']), { errors: [], patch: { captionFont: baseline.fontFamily } });
    raw['set-font'] = 'Impact, sans-serif';
    assert.deepStrictEqual(read(raw, ['fontFamily']),
        { errors: [], patch: { fontFamily: 'Impact, sans-serif', captionFont: 'Impact, sans-serif' } });
    raw['set-caption-font'] = 'Georgia, serif';
    assert.deepStrictEqual(read(raw, ['fontFamily']), { errors: [], patch: { fontFamily: 'Impact, sans-serif' } },
        'a message font of its own does not follow the timer font');

    // shortcuts: three fields, one setting
    raw = rawFormFor(h, baseline);
    raw['hotkey-reset'] = 'KeyT';
    assert.deepStrictEqual(read(raw, ['hotkeys']),
        { errors: [], patch: { hotkeys: { toggle: 'Space', reset: 'KeyT', message: 'KeyM' } } });
});

test('the change count has singular and plural in EN and PT', () => {
    const { changesLabelKey } = settingsHelpers();
    assert.strictEqual(changesLabelKey(0), 'changes_none');
    assert.strictEqual(changesLabelKey(1), 'changes_one');
    assert.strictEqual(changesLabelKey(2), 'changes_many');
    assert.strictEqual(changesLabelKey(17), 'changes_many');
    const I18N = i18nTable();
    for (const lang of ['en', 'pt']) {
        for (const key of ['changes_none', 'changes_one', 'changes_many', 'discard', 'applied', 'apply_invalid',
            'apply_rejected', 'apply_failed', 'err_number', 'err_range', 'err_integer', 'err_empty', 'err_too_long',
            'test_invalid', 'test_rejected', 'test_failed', 'pin_remove', 'pin_keep', 'pin_remove_ph', 'pin_hint']) {
            assert.ok(typeof I18N[lang][key] === 'string' && I18N[lang][key] !== '', lang + '.' + key + ' exists');
        }
        assert.match(I18N[lang].changes_one, /\b1\b/, lang + ': the singular says 1');
        assert.ok(I18N[lang].changes_many.includes('{n}'), lang + ': the plural carries the number');
        assert.notStrictEqual(I18N[lang].changes_one.replace('1', '{n}'), I18N[lang].changes_many, lang + ': singular and plural differ');
    }
    assert.strictEqual(I18N.en.changes_one, '1 change to apply');
    assert.strictEqual(I18N.en.changes_many, '{n} changes to apply');
    assert.strictEqual(I18N.pt.changes_one, '1 alteração por aplicar');
    assert.strictEqual(I18N.pt.changes_many, '{n} alterações por aplicar');
    // the PIN help no longer tells the operator to clear the box and save
    assert.doesNotMatch(html, /Clear the box and save to remove the PIN/);
});

test('Discard, the change count and Remove PIN exist', () => {
    assert.match(html, /<button type="button" id="btn-discard-settings" class="btn-ghost" onclick="discardSettings\(\)" data-i18n="discard" disabled>/,
        'btn-discard-settings: ghost button, disabled until something changes');
    assert.match(html, /<button type="button" id="btn-apply-settings" class="btn-primary" onclick="applySettings\(\)" data-i18n="apply" disabled>/,
        'btn-apply-settings: disabled until something changes');
    assert.match(html, /<div id="apply-count"[^>]*><\/div>/, 'apply-count');
    assert.match(html, /<button type="button" id="btn-remove-pin" class="[^"]*\bhidden\b[^"]*" onclick="removePin\(\)" data-i18n="pin_remove">/,
        'btn-remove-pin: hidden until a PIN is set');
    assert.ok(sectionMarkup('system').includes(' id="btn-remove-pin"'), 'btn-remove-pin sits in the System section');
    // the amber dot on the section head and on the group title
    const dot = cssRule('.set-section.has-pending > .set-section-head .set-section-name::after,\n        .setting-group.has-pending > h3 .set-group-title::after');
    assert.match(dot, /background:\s*var\(--amber\);/, 'the pending marker is amber');
    assert.match(dot, /border-radius:\s*50%;/, 'the pending marker is a dot');
});

test('APPLY sends the difference; nothing in Settings saves on its own', () => {
    const script = inlineScript();
    const apply = pageFunctionSource('applySettings');
    assert.match(apply, /diffSettings\(settingsBaseline, form\.values\)/, 'APPLY sends diffSettings(baseline, form)');
    assert.match(apply, /if \(form\.errors\.length\)/, 'APPLY stops at the first invalid field');
    assert.ok(apply.indexOf('form.errors.length') < apply.indexOf('fetchApi('), 'the check comes before the request');
    assert.doesNotMatch(apply, /\|\|\s*(\d|')/, 'reading the form has no "|| default"');
    assert.doesNotMatch(apply, /parseInt\(/, 'reading the form does not use parseInt');
    assert.doesNotMatch(apply, /currentSettings\s*=/, 'the screen does not change before the server accepts');
    assert.match(apply, /r\.status === 400/, 'a refusal of the server is told apart');

    // a settingsUpdate is merged, never ignored
    assert.doesNotMatch(script, /settingsDirty/, 'the old all-or-nothing flag is gone');
    assert.match(pageFunctionSource('populateSettingsForm'), /mergeRemoteSettings\(/, 'the form takes server settings through mergeRemoteSettings');
    const start = script.indexOf("socket.on('settingsUpdate'");
    const handler = script.slice(start, script.indexOf('socket.on(', start + 1));
    assert.match(handler, /populateSettingsForm\(s\);/, 'settingsUpdate always reaches the form');
    assert.doesNotMatch(handler, /populateHotkeyFields\(/, 'settingsUpdate does not overwrite a pending shortcut');

    // the shortcuts wait for APPLY: the only request with a hotkeys body is gone
    assert.doesNotMatch(script, /JSON\.stringify\(\{ hotkeys: hotkeys \}\)/, 'capturing a key does not post');
    assert.doesNotMatch(script, /currentSettings\.hotkeys = /, 'capturing a key does not change the shortcuts in use');
    // requests to /api/settings left in the page: APPLY, the three display menus, the clock chip, External Sync
    const posts = (script.match(/fetchApi\('\/api\/settings' \+ pinQuery\(\)/g) || []).length;
    assert.strictEqual((script.match(/'\/api\/settings'/g) || []).length, posts, 'every settings request goes through fetchApi with the PIN');
});

test('the screenshot script posts no setting the server refuses', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'capture-screenshots.js'), 'utf8').replace(/\r\n/g, '\n');
    assert.doesNotMatch(src, /prestartLabel/, 'prestartLabel is not a setting any more');
});

// --- phase 3, task 3: sounds wait for APPLY ---

const AUDIO_TYPES = ['end', 'warning', 'danger'];

test('countPendingChanges counts settings, PIN and staged audio', () => {
    const { countPendingChanges } = pageFunctions('countPendingChanges');
    const upload = { action: 'upload', name: 'beep.wav', data: 'data:audio/wav;base64,AAAA' };
    assert.strictEqual(countPendingChanges({}, null, {}), 0, 'nothing pending');
    assert.strictEqual(countPendingChanges({ timerX: 10, timerY: 20 }, null, {}), 2, 'two settings');
    assert.strictEqual(countPendingChanges({}, { value: '1234' }, {}), 1, 'a new PIN');
    assert.strictEqual(countPendingChanges({}, { value: '' }, {}), 1, 'removing the PIN is a change too');
    assert.strictEqual(countPendingChanges({}, null, { end: upload }), 1, 'one sound to upload');
    assert.strictEqual(countPendingChanges({}, null, { end: upload, danger: { action: 'clear' } }), 2, 'an upload and a removal');
    assert.strictEqual(countPendingChanges({ timerX: 10 }, { value: '' }, { warning: { action: 'clear' } }), 3, 'one of each');
    // a setting whose new value is false, 0 or '' is still one change
    assert.strictEqual(countPendingChanges({ showSeconds: false, timerX: 0, webhookUrl: '' }, null, {}), 3);
});

test('the last staged change of a sound is the one that counts', () => {
    const { stageAudioChange, countPendingChanges } = pageFunctions('stageAudioChange', 'countPendingChanges');
    const a = { action: 'upload', name: 'a.wav', data: 'data:audio/wav;base64,AAAA' };
    const b = { action: 'upload', name: 'b.wav', data: 'data:audio/wav;base64,BBBB' };
    const clear = { action: 'clear' };
    const loaded = { end: true, warning: false, danger: false };

    const start = {};
    const one = stageAudioChange(start, loaded, 'warning', a);
    assert.deepStrictEqual(one, { warning: a });
    assert.deepStrictEqual(start, {}, 'the object passed in is not changed');
    assert.deepStrictEqual(stageAudioChange(one, loaded, 'warning', b), { warning: b }, 'a second file replaces the first');

    // upload then clear
    assert.deepStrictEqual(stageAudioChange({ end: a }, loaded, 'end', clear), { end: clear },
        'a sound is loaded: the removal is what stays');
    assert.deepStrictEqual(stageAudioChange({ warning: a }, loaded, 'warning', clear), {},
        'no sound is loaded: there is nothing to remove, so nothing stays');
    // clear then upload
    assert.deepStrictEqual(stageAudioChange({ end: clear }, loaded, 'end', a), { end: a }, 'the upload is what stays');
    // clear with nothing loaded and nothing staged
    assert.deepStrictEqual(stageAudioChange({}, loaded, 'danger', clear), {});
    // the other sounds are left alone, and each sound counts once
    const two = stageAudioChange(stageAudioChange({ danger: b }, loaded, 'end', a), loaded, 'end', clear);
    assert.deepStrictEqual(two, { danger: b, end: clear });
    assert.strictEqual(countPendingChanges({}, null, two), 2);
});

test('uploadAudio and clearAudio stage; only flushStagedAudio calls the audio API', () => {
    const script = inlineScript();
    for (const name of ['uploadAudio', 'clearAudio']) {
        const body = pageFunctionSource(name);
        assert.doesNotMatch(body, /fetch(Api)?\(/, name + ' sends no request');
        assert.doesNotMatch(body, /\/api\//, name + ' names no API address');
        assert.match(body, /stageAudio\(/, name + ' stages the change');
    }
    assert.match(pageFunctionSource('stageAudio'), /stagedAudio = stageAudioChange\(stagedAudio, audioLoaded, type, change\)/,
        'staging goes through stageAudioChange');
    assert.match(script, /\n        var stagedAudio = \{\};/, 'stagedAudio starts empty');

    const flush = pageFunctionSource('flushStagedAudio');
    assert.match(flush, /fetchApi\('\/api\/audio\/upload' \+ pinQuery\(\)/, 'uploads go to the current address, with the PIN');
    assert.match(flush, /'\/api\/audio\/clear\?type=' \+ type/, 'removals go to the current address');
    // the page names the audio API nowhere else
    assert.strictEqual((script.match(/\/api\/audio/g) || []).length, (flush.match(/\/api\/audio/g) || []).length,
        'every audio request of the page is in flushStagedAudio');
    // the three rows are still there, with the ids they had
    for (const type of AUDIO_TYPES) {
        assert.ok(html.includes('id="audio-' + type + '-input" accept="audio/*" class="hidden" onchange="uploadAudio(\'' + type + '\', this)"'), type + ': file input');
        assert.ok(html.includes('id="audio-' + type + '-name"'), type + ': name');
        assert.ok(html.includes('id="audio-' + type + '-status"'), type + ': status');
        assert.ok(html.includes('onclick="clearAudio(\'' + type + '\')"'), type + ': CLEAR');
    }
});

test('APPLY sends the sounds after the settings are accepted; Discard sends nothing', () => {
    const apply = pageFunctionSource('applySettings');
    const post = apply.indexOf("fetchApi('/api/settings'");
    const flushCall = apply.indexOf('flushStagedAudio(');
    assert.ok(post >= 0 && flushCall > post, 'the sounds leave after the settings request');
    assert.match(apply, /if \(!accepted\) return;\s*return flushStagedAudio\(\)/, 'no sound leaves when the settings were not accepted');
    assert.strictEqual((apply.match(/flushStagedAudio\(/g) || []).length, 1, 'one place sends the sounds');

    // Discard forgets the staged sounds and sends nothing (Review Focus 5)
    const discard = pageFunctionSource('discardSettings');
    assert.match(discard, /stagedAudio = \{\};/, 'Discard empties stagedAudio');
    assert.doesNotMatch(discard, /fetch(Api)?\(|flushStagedAudio\(/, 'Discard sends no request');

    // the count and the amber dots take the staged sounds in
    const refresh = pageFunctionSource('refreshSettingsPending');
    assert.match(refresh, /settingsPendingCount = countPendingChanges\(pending, pinChange, stagedAudio\);/, 'apply-count counts the staged sounds');
    assert.match(refresh, /markPendingAround\(document\.getElementById\('audio-' \+ type \+ '-status'\)\)/, 'the group and the section of a staged sound are marked');

    // a sound that fails stays staged and is named in the message
    const flush = pageFunctionSource('flushStagedAudio');
    assert.match(flush, /failed\.push\(type\)/, 'a request that fails is recorded');
    assert.match(flush, /if \(stagedAudio\[type\] === sent\) delete stagedAudio\[type\];/, 'only a sound that was sent stops being pending');
    assert.match(apply, /t\('apply_audio_failed'\)/, 'the message says which sound failed');
});

test('the pending sound texts exist in EN and PT', () => {
    const I18N = i18nTable();
    for (const lang of ['en', 'pt']) {
        for (const key of ['audio_pending_upload', 'audio_pending_clear', 'apply_audio_failed']) {
            assert.ok(typeof I18N[lang][key] === 'string' && I18N[lang][key] !== '', lang + '.' + key + ' exists');
        }
        assert.ok(I18N[lang].audio_pending_upload.includes('{name}'), lang + ': the pending upload carries the file name');
        assert.ok(I18N[lang].apply_audio_failed.includes('{sounds}'), lang + ': the failure message carries the sound names');
    }
    assert.strictEqual(I18N.en.audio_pending_upload, 'pending: {name}');
    assert.strictEqual(I18N.en.audio_pending_clear, 'pending: remove');
    assert.match(cssRule('.audio-file-name.pending'), /color:\s*var\(--amber\);/, 'a pending sound is amber like the other markers');
    // the row is drawn again when the language changes
    assert.match(pageFunctionSource('applyLanguage'), /renderAudioRows\(\);/);
});

test('presetPatch clamps a saved preset into the range the server accepts', () => {
    const { SETTINGS_FIELDS, presetPatch } = settingsHelpers();
    const keys = ['bgMode', 'bgColor', 'timerSize', 'colorNormal', 'fontFamily'];
    // a v3.0.1 preset: the old version stored any timerSize, the server now refuses above 40
    const out = presetPatch({ bgMode: 'color', bgColor: '#101010', timerSize: 60, colorNormal: 'red', fontFamily: 'Arial', extra: 1 }, keys, SETTINGS_FIELDS);
    assert.strictEqual(out.timerSize, 40, 'a number above the limit is brought to it');
    assert.strictEqual(presetPatch({ timerSize: 1 }, keys, SETTINGS_FIELDS).timerSize, 4, 'and one below it');
    assert.strictEqual(presetPatch({ timerSize: '22' }, keys, SETTINGS_FIELDS).timerSize, 22, 'a numeric text is read as a number');
    assert.strictEqual(out.bgMode, 'color');
    assert.strictEqual(out.bgColor, '#101010');
    assert.strictEqual(out.fontFamily, 'Arial', 'a key with no field of its own passes through');
    assert.ok(!('colorNormal' in out), 'a value that cannot be read at all is left out, not sent');
    assert.ok(!('extra' in out), 'only the preset keys are taken');
    assert.ok(!('bgMode' in presetPatch({ bgMode: 'sparkle' }, keys, SETTINGS_FIELDS)), 'a select value that is not an option is left out');
});

// --- phase 4, task 2: External Sync fields under APPLY, TEST CONNECTION with the pending values ---

const SYNC_GROUP_KEYS = {
    resolume: ['syncHost', 'syncPort', 'syncTarget'],
    pixera: ['syncPixeraHost', 'syncPixeraPort', 'syncPixeraTimeline', 'syncPixeraFraming'],
    http: ['syncHttpUrl', 'syncHttpPath', 'syncHttpDuration'],
    osc: ['syncOscPort', 'syncOscAddress', 'syncOscMode', 'syncDuration'],
};

test('SETTINGS_FIELDS has the sync fields with the keys and limits of the server', () => {
    const { SETTINGS_FIELDS } = settingsHelpers();
    const expected = {
        'sync-provider': 'syncProvider', 'sync-host': 'syncHost', 'sync-port': 'syncPort', 'sync-target': 'syncTarget',
        'sync-pixera-host': 'syncPixeraHost', 'sync-pixera-port': 'syncPixeraPort',
        'sync-pixera-timeline': 'syncPixeraTimeline', 'sync-pixera-framing': 'syncPixeraFraming',
        'sync-http-url': 'syncHttpUrl', 'sync-http-path': 'syncHttpPath', 'sync-http-duration': 'syncHttpDuration',
        'sync-osc-port': 'syncOscPort', 'sync-osc-address': 'syncOscAddress', 'sync-osc-mode': 'syncOscMode',
        'sync-duration': 'syncDuration',
    };
    for (const id of Object.keys(expected)) {
        const f = fieldById(SETTINGS_FIELDS, id);
        assert.strictEqual(f.key, expected[id], 'key of ' + id);
        const rule = SETTINGS_SCHEMA[f.key];
        assert.ok(rule, 'the server has a rule for ' + f.key);
        if (f.kind === 'number') {
            assert.deepStrictEqual([f.min, f.max, f.integer === true], [rule.min, rule.max, rule.integer === true], 'limits of ' + id);
        }
        if (f.kind === 'text') assert.strictEqual(f.maxLength, rule.maxLength, 'text limit of ' + id);
    }
    for (const id of ['sync-http-path', 'sync-pixera-timeline', 'sync-osc-address']) {
        assert.strictEqual(fieldById(SETTINGS_FIELDS, id).required, true, id + ' cannot be empty');
    }
    for (const id of ['sync-host', 'sync-pixera-host', 'sync-http-url']) {
        assert.ok(!fieldById(SETTINGS_FIELDS, id).required, id + ' may be empty');
    }
    assert.strictEqual(fieldById(SETTINGS_FIELDS, 'sync-target').kind, 'select');
    assert.ok(!fieldById(SETTINGS_FIELDS, 'sync-target').values, 'the target is text: "selected" or a column');
});

test('a sync port outside 1..65535 or empty is refused, 65535 is accepted', () => {
    const { SETTINGS_FIELDS, parseSettingsField } = settingsHelpers();
    for (const id of ['sync-port', 'sync-pixera-port', 'sync-osc-port']) {
        const f = fieldById(SETTINGS_FIELDS, id);
        assert.strictEqual(parseSettingsField(f, '99999').error, 'out_of_range', id + ' 99999');
        assert.strictEqual(parseSettingsField(f, '0').error, 'out_of_range', id + ' 0');
        assert.strictEqual(parseSettingsField(f, '').error, 'empty', id + ' empty');
        assert.strictEqual(parseSettingsField(f, '80.5').error, 'not_integer', id + ' not whole');
        assert.deepStrictEqual(parseSettingsField(f, '65535'), { ok: true, value: 65535 }, id + ' 65535');
    }
    const duration = fieldById(SETTINGS_FIELDS, 'sync-duration');
    assert.strictEqual(parseSettingsField(duration, '0').ok, false);
    assert.strictEqual(parseSettingsField(duration, '360000').ok, false);
    assert.deepStrictEqual(parseSettingsField(duration, '359999'), { ok: true, value: 359999 });
    // required texts and text limits
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-http-path'), '  ').error, 'empty');
    assert.deepStrictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-host'), ''), { ok: true, value: '' });
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-http-url'), 'x'.repeat(2049)).error, 'too_long');
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-http-url'), 'x'.repeat(2048)).ok, true);
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-osc-address'), 'x'.repeat(256)).error, 'too_long');
    // the options of the selects
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-provider'), 'osc').ok, true);
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-provider'), 'midi').error, 'not_an_option');
    assert.strictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-target'), 'selected').ok, true);
    assert.deepStrictEqual(parseSettingsField(fieldById(SETTINGS_FIELDS, 'sync-target'), '12'), { ok: true, value: '12' });
});

test('the sync fields typed in the form become a patch of the sync keys that changed', () => {
    const h = settingsHelpers();
    const baseline = h.settingsBaselineFrom(serverDefaults());
    const raw = rawFormFor(h, baseline);
    assert.deepStrictEqual(h.diffSettings(baseline, h.settingsFormValues(baseline, raw, ['syncHost']).values), {}, 'an untouched form has nothing to apply');
    raw['sync-host'] = ' 192.168.1.10 ';
    raw['sync-pixera-host'] = '192.168.1.20';
    let form = h.settingsFormValues(baseline, raw, ['syncHost']);
    assert.deepStrictEqual(h.diffSettings(baseline, form.values), { syncHost: '192.168.1.10' }, 'the Pixera IP is its own key and was not touched');
    raw['sync-port'] = '99999';
    form = h.settingsFormValues(baseline, raw, ['syncHost', 'syncPort']);
    assert.deepStrictEqual(form.errors, [{ id: 'sync-port', key: 'syncPort', error: 'out_of_range' }]);
    assert.deepStrictEqual(h.diffSettings(baseline, form.values), { syncHost: '192.168.1.10' }, 'the other edit of the group stays pending');
});

test('syncTestPatch carries the provider and the keys of its group only', () => {
    const { syncTestPatch } = settingsHelpers();
    const values = {
        syncProvider: 'none', syncHost: 'r', syncPort: 1, syncTarget: '1',
        syncPixeraHost: 'p', syncPixeraPort: 2, syncPixeraTimeline: 'T', syncPixeraFraming: 'header',
        syncHttpUrl: 'u', syncHttpPath: 'x', syncHttpDuration: 3,
        syncOscPort: 4, syncOscAddress: '/a', syncOscMode: 'seconds', syncDuration: 5,
        timerX: 50, syncFollow: true,
    };
    for (const provider of Object.keys(SYNC_GROUP_KEYS)) {
        const patch = syncTestPatch('none', Object.assign({}, values, { syncProvider: provider }));
        assert.deepStrictEqual(Object.keys(patch).sort(), ['syncProvider'].concat(SYNC_GROUP_KEYS[provider]).sort(), provider);
        assert.strictEqual(patch.syncProvider, provider);
        for (const key of SYNC_GROUP_KEYS[provider]) assert.strictEqual(patch[key], values[key], provider + ' ' + key);
    }
    assert.deepStrictEqual(syncTestPatch('osc', values), { syncProvider: 'none' }, 'none tests nothing but the source');
    // the provider of the baseline is the fallback when the form does not say
    assert.strictEqual(syncTestPatch('osc', { syncOscPort: 9 }).syncProvider, 'osc');
});

test('syncTestPlan stops at the first invalid field of the chosen group only', () => {
    const { syncTestPlan } = settingsHelpers();
    const values = { syncProvider: 'resolume', syncHost: '10.0.0.5', syncPort: 8080, syncTarget: '1', syncOscPort: 9001 };
    const ok = syncTestPlan('none', { values, errors: [] });
    assert.strictEqual(ok.error, null);
    assert.deepStrictEqual(ok.patch, { syncProvider: 'resolume', syncHost: '10.0.0.5', syncPort: 8080, syncTarget: '1' });
    const bad = { id: 'sync-port', key: 'syncPort', error: 'out_of_range' };
    const blocked = syncTestPlan('none', { values, errors: [bad] });
    assert.deepStrictEqual(blocked.error, bad);
    assert.strictEqual(blocked.patch, null);
    const other = { id: 'sync-osc-port', key: 'syncOscPort', error: 'empty' };
    assert.strictEqual(syncTestPlan('none', { values, errors: [other] }).error, null, 'a field of another group does not block the test');
    assert.strictEqual(syncTestPlan('none', { values: { syncProvider: 'none' }, errors: [bad] }).error, null, 'none has no group');
});

// runs syncTest with the page around it replaced: fake element for the result, a recorded fetch
function syncTestHarness(form, answer) {
    const names = ['syncTest', 'syncTestPlan', 'syncTestPatch', 'showSyncTestResult', 'clearSyncTestResult'];
    const I18N = i18nTable();
    const el = { textContent: '', style: {}, className: '' };
    const calls = [];
    const focused = [];
    const code = 'var syncTestSeq = 0; var settingsBaseline = { syncProvider: "none" };\n' + names.map(pageFunctionSource).join('\n') +
        '\nreturn { run: syncTest, clear: clearSyncTestResult };';
    const api = new Function('document', 'fetchApi', 'pinQuery', 't', 'readSettingsForm', 'settingsFieldById', 'settingsFieldName',
        'settingsErrorText', 'focusSettingsField', code)(
        { getElementById: (id) => (id === 'sync-test-result' ? el : { id }) },
        (url, opts) => { calls.push({ url, opts }); return answer ? answer() : new Promise(() => {}); },
        () => '?pin=1234',
        (key) => I18N.en[key],
        () => form,
        () => ({ kind: 'number', min: 1, max: 65535 }),
        () => 'Resolume › Port',
        () => 'enter a number from 1 to 65535',
        (target) => focused.push(target.id));
    return { api, el, calls, focused };
}

function jsonAnswer(status, body) {
    return () => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
}

test('TEST CONNECTION posts the pending values of the chosen group with the PIN', async () => {
    const form = {
        values: { syncProvider: 'osc', syncOscPort: 9100, syncOscAddress: '/a', syncOscMode: 'seconds', syncDuration: 30, syncHost: 'x', timerX: 1 },
        errors: [],
    };
    const h = syncTestHarness(form, jsonAnswer(200, { ok: true, detail: 'listening' }));
    h.api.run();
    assert.strictEqual(h.calls.length, 1);
    assert.strictEqual(h.calls[0].url, '/api/sync/test?pin=1234');
    assert.strictEqual(h.calls[0].opts.method, 'POST');
    assert.deepStrictEqual(JSON.parse(h.calls[0].opts.body), { syncProvider: 'osc', syncOscPort: 9100, syncOscAddress: '/a', syncOscMode: 'seconds', syncDuration: 30 });
    await new Promise((r) => setTimeout(r, 5));
    assert.strictEqual(h.el.textContent, '✓ listening');
});

test('TEST CONNECTION with an invalid field names it and sends nothing', () => {
    const form = {
        values: { syncProvider: 'resolume', syncHost: '10.0.0.5', syncPort: 8080, syncTarget: '1' },
        errors: [{ id: 'sync-port', key: 'syncPort', error: 'out_of_range' }],
    };
    const h = syncTestHarness(form);
    h.api.run();
    assert.strictEqual(h.calls.length, 0, 'no request');
    assert.match(h.el.textContent, /Resolume › Port/, 'the name of the field');
    assert.match(h.el.textContent, /enter a number from 1 to 65535/, 'and the reason');
    assert.deepStrictEqual(h.focused, ['sync-port'], 'the cursor goes to the field');
});

test('TEST CONNECTION shows what the server says when it refuses the values', async () => {
    const form = { values: { syncProvider: 'http', syncHttpUrl: 'u', syncHttpPath: 'p', syncHttpDuration: 5 }, errors: [] };
    const h = syncTestHarness(form, jsonAnswer(400, { error: 'invalid_settings', details: ['invalid value for syncHttpDuration: out of range'] }));
    h.api.run();
    await new Promise((r) => setTimeout(r, 5));
    assert.match(h.el.textContent, /invalid value for syncHttpDuration: out of range/);
    assert.strictEqual(h.el.style.color, 'var(--red)');
});

test('the test result is cleared when a sync field changes, and a late answer is dropped', async () => {
    const form = { values: { syncProvider: 'resolume', syncHost: 'h', syncPort: 1, syncTarget: '1' }, errors: [] };
    let release;
    const h = syncTestHarness(form, () => new Promise((resolve) => { release = resolve; }));
    h.api.run();
    assert.strictEqual(h.el.textContent, '...');
    h.api.clear();
    assert.strictEqual(h.el.textContent, '', 'cleared');
    release({ ok: true, status: 200, json: () => Promise.resolve({ ok: true, detail: 'late' }) });
    await new Promise((r) => setTimeout(r, 5));
    assert.strictEqual(h.el.textContent, '', 'the answer of the old values is not shown');
    // the page clears it from the one place every change goes through
    const refresh = functionBody('refreshSettingsPending');
    assert.match(refresh, /syncFieldsSignature\(\)/, 'refreshSettingsPending notices a change of any sync field');
    assert.match(functionBody('syncFieldsSignature'), /\^sync/, 'the signature covers the sync fields');
    assert.match(functionBody('clearSyncTestResult'), /syncTestSeq\+\+/, 'clearing also drops an answer on its way');
});

test('a field without a label is named by its aria-label', () => {
    const { settingsFieldName } = pageFunctions('settingsFieldName');
    const el = (title, label, ariaLabel, id) => ({
        id,
        closest: (sel) => (sel === '.setting-group' ? { querySelector: () => ({ textContent: ' ' + title + ' ' }) }
            : (label ? { querySelector: () => ({ textContent: label }) } : null)),
        getAttribute: (name) => (name === 'aria-label' ? ariaLabel : null),
    });
    assert.strictEqual(settingsFieldName(el('Resolume', null, 'Port', 'sync-port')), 'Resolume › Port');
    assert.strictEqual(settingsFieldName(el('Active Source', null, 'Active Source', 'sync-provider')), 'Active Source', 'the same text is not said twice');
    assert.strictEqual(settingsFieldName(el('Display', 'Seconds', null, 'x')), 'Display › Seconds', 'a label wins when there is one');
    assert.strictEqual(settingsFieldName(el('Display', null, null, 'set-x')), 'Display', 'no label at all: the group');
    assert.match(html, /querySelectorAll\('\[data-i18n-label\]'\)/, 'applyLanguage translates the names');
});

test('syncCmd hands the query string to api() as the parameter, so the PIN is added with &', () => {
    const calls = [];
    const syncCmd = new Function('api', pageFunctionSource('syncCmd') + '\nreturn syncCmd;')(function(cmd, param) { calls.push([cmd, param]); });
    syncCmd('follow?value=1');
    syncCmd('now');
    assert.deepStrictEqual(calls[0], ['sync/follow', '?value=1']);
    assert.strictEqual(calls[1][0], 'sync/now');
    assert.ok(!calls[1][1], 'no parameter for a command without a query');
});

// --- phase 5, task 3: the Output row of every strip (Display, Window, Web Timer) ---

const OUTPUT_TIMERS = ['main', 'timer2', 'sync'];
const OUTPUT_VIEWS = { main: '', timer2: '?view=timer2', sync: '?view=sync' };
const OUTPUT_DISPLAY_KEYS = { main: 'presenterDisplayId', timer2: 'presenter2DisplayId', sync: 'presenterSyncDisplayId' };
const OUTPUT_FUNCTIONS = [
    'outputRowView', 'normalizeOutputStatus', 'webTimerPath', 'webTimerLink', 'outputMenuChoice', 'displayLabel',
    'toggleOutput', 'openWebTimerOutput', 'copyWebLink', 'selectOutputDisplay', 'refreshOutputs',
    'refreshOutputDisplays', 'renderOutputButton', 'renderOutputs', 'buildOutputMenu', 'toggleOutputMenu', 'closeOutputMenus', 'initOutputs',
];

// a one-line top-level "var NAME = ...;" of the page script
function pageVarLine(name) {
    const m = inlineScript().match(new RegExp('\\n        (var ' + name + ' = [^\\n]*;)'));
    assert.ok(m, 'expected a one-line top-level var ' + name + ' in the script');
    return m[1];
}

function noMonitors() { return { main: { display: false, window: false }, timer2: { display: false, window: false }, sync: { display: false, window: false } }; }

test('outputRowView: outside Electron only the Web Timer is shown', () => {
    const I18N = i18nTable();
    const { outputRowView } = new Function('t', pageFunctionSource('outputRowView') + '\nreturn { outputRowView };')((k) => I18N.en[k]);
    const v = outputRowView({ display: false, window: false }, false, 0);
    assert.strictEqual(v.display.visible, false);
    assert.strictEqual(v.window.visible, false);
    assert.strictEqual(v.webTimer.visible, true);
    // a missing status does not throw
    assert.strictEqual(outputRowView(undefined, false, 0).webTimer.visible, true);
});

test('outputRowView: no external monitor, all closed, Display open, Window open (EN and PT)', () => {
    const I18N = i18nTable();
    const make = (lang) => new Function('t', pageFunctionSource('outputRowView') + '\nreturn outputRowView;')((k) => I18N[lang][k]);
    const view = make('en');

    // Electron without an external monitor: Display disabled with the reason, Window free
    const lone = view({ display: false, window: false }, true, 0);
    assert.deepStrictEqual([lone.display.visible, lone.display.active, lone.display.disabled], [true, false, true]);
    assert.strictEqual(lone.display.hint, I18N.en.out_hint_no_display);
    assert.match(lone.display.hint, /external monitor/i, 'the hint says why');
    assert.deepStrictEqual([lone.window.visible, lone.window.active, lone.window.disabled, lone.window.hint], [true, false, false, '']);

    // external monitor, everything closed: both can be opened
    const idle = view({ display: false, window: false }, true, 1);
    assert.deepStrictEqual([idle.display.disabled, idle.display.active, idle.display.hint], [false, false, '']);
    assert.deepStrictEqual([idle.window.disabled, idle.window.active, idle.window.hint], [false, false, '']);
    assert.strictEqual(idle.display.label, 'OPEN DISPLAY');
    assert.strictEqual(idle.window.label, 'OPEN WINDOW');

    // Display open: it shows CLOSE and stays usable; the Window cannot open and says why
    const dOpen = view({ display: true, window: false }, true, 1);
    assert.deepStrictEqual([dOpen.display.active, dOpen.display.disabled, dOpen.display.label], [true, false, 'CLOSE DISPLAY']);
    assert.deepStrictEqual([dOpen.window.active, dOpen.window.disabled], [false, true]);
    assert.strictEqual(dOpen.window.hint, I18N.en.out_hint_display_open);
    assert.match(dOpen.window.hint, /display/i);

    // Window open: the other way round
    const wOpen = view({ display: false, window: true }, true, 1);
    assert.deepStrictEqual([wOpen.window.active, wOpen.window.disabled, wOpen.window.label], [true, false, 'CLOSE WINDOW']);
    assert.deepStrictEqual([wOpen.display.active, wOpen.display.disabled], [false, true]);
    assert.strictEqual(wOpen.display.hint, I18N.en.out_hint_window_open);

    // a Display that is open while its monitor is gone can still be closed
    const gone = view({ display: true, window: false }, true, 0);
    assert.deepStrictEqual([gone.display.active, gone.display.disabled], [true, false]);

    // Portuguese: ABRIR / FECHAR
    const pt = make('pt');
    assert.strictEqual(pt({ display: false, window: false }, true, 1).display.label, 'ABRIR ECRÃ');
    assert.strictEqual(pt({ display: true, window: false }, true, 1).display.label, 'FECHAR ECRÃ');
    assert.strictEqual(pt({ display: false, window: false }, true, 1).window.label, 'ABRIR JANELA');
    assert.strictEqual(pt({ display: false, window: true }, true, 1).window.label, 'FECHAR JANELA');
    assert.strictEqual(pt({ display: false, window: false }, true, 0).display.hint, I18N.pt.out_hint_no_display);
});

test('the output texts exist in EN and PT', () => {
    const I18N = i18nTable();
    const keys = ['out_open_display', 'out_close_display', 'out_open_window', 'out_close_window', 'out_web_timer',
        'out_hint_no_display', 'out_hint_window_open', 'out_hint_display_open', 'out_choose_monitor', 'out_no_monitors',
        'out_web_menu', 'out_copy_link', 'out_copied', 'out_copy_failed'];
    const missing = [];
    for (const key of keys) for (const lang of ['en', 'pt']) if (typeof I18N[lang][key] !== 'string' || !I18N[lang][key]) missing.push(lang + '.' + key);
    assert.deepStrictEqual(missing, []);
    assert.strictEqual(I18N.en.out_open_display, 'OPEN DISPLAY');
    assert.strictEqual(I18N.pt.out_close_display, 'FECHAR ECRÃ');
    assert.match(I18N.en.out_close_window, /CLOSE/);
    assert.match(I18N.pt.out_open_window, /ABRIR/);
    // the keys of the buttons this row replaces are gone
    for (const lang of ['en', 'pt']) for (const old of ['external_display', 'remote', 'open_display', 'sync_open_display']) {
        assert.ok(!(old in I18N[lang]), lang + '.' + old + ' is unused now');
    }
});

test('every strip has the Output row: Display with a monitor menu, Window, Web Timer with Copy link', () => {
    for (const timer of OUTPUT_TIMERS) {
        const markup = stripMarkup('strip-' + timer);
        const ids = ['display-group', 'display', 'display-caret', 'display-menu', 'window', 'web', 'web-caret', 'web-menu', 'copy', 'hint']
            .map((x) => 'out-' + timer + '-' + x);
        assert.deepStrictEqual(ids.filter((id) => !markup.includes(' id="' + id + '"')), [], 'ids of the Output row of #strip-' + timer);
        const order = ['display', 'window', 'web'].map((x) => markup.indexOf(' id="out-' + timer + '-' + x + '"'));
        assert.ok(order[0] < order[1] && order[1] < order[2], 'Display, then Window, then Web Timer in #strip-' + timer);
        assert.ok(markup.includes("toggleOutput('" + timer + "', 'display')"), 'Display button toggles the Display of ' + timer);
        assert.ok(markup.includes("toggleOutput('" + timer + "', 'window')"), 'Window button toggles the Window of ' + timer);
        assert.ok(markup.includes("openWebTimerOutput('" + timer + "')"), 'Web Timer button opens the page of ' + timer);
        assert.ok(markup.includes("copyWebLink('" + timer + "')"), 'Copy link of ' + timer);
        assert.ok(markup.includes('data-i18n="strip_output"'), 'the row is labelled Output');
        // Display and Window start hidden: only an Electron window shows them
        assert.ok(markup.includes('<div class="header-dropdown hidden" id="out-' + timer + '-display-group">'), 'the Display group starts hidden in #strip-' + timer);
        assert.ok(/<button class="header-btn hidden" id="out-[a-z0-9]+-window"/.test(markup), 'the Window button starts hidden in #strip-' + timer);
    }
    // the old controls are gone, and the header button that opened remote.html with them
    assert.ok(!html.includes("window.open('/remote.html'"), 'no button opens remote.html');
    for (const gone of ['btn-presenter', 'btn-timer2-presenter', 'btn-sync-presenter', 'display-menu', 'timer2-display', 'sync-display']) {
        assert.ok(!html.includes(' id="' + gone + '"'), gone + ' is removed');
    }
    const script = inlineScript();
    for (const gone of ['populateTimer2Displays', 'populateSyncDisplays', 'toggleTimer2PresenterWindow', 'toggleSyncPresenterWindow',
        'togglePresenter', 'updateTimer2PresenterButton', 'updateSyncPresenterButton', 'toggleDisplayMenu', 'selectPresenterDisplay',
        'getPresenterStatus', 'toggleSyncPresenter', 'toggleTimer2Presenter', 'onSyncPresenterStatus', 'onTimer2PresenterStatus']) {
        assert.ok(!script.includes(gone), gone + ' is gone from the page script');
    }
    // the Settings select and its record stay (an Apply-based setting)
    assert.ok(html.includes(' id="set-presenter-display"'), 'the Settings select stays');
    assert.ok(inlineScript().includes("{ id: 'set-presenter-display', key: 'presenterDisplayId', kind: 'select', numeric: true }"), 'and its SETTINGS_FIELDS entry');
    // the keys the old header button had are not used by the page any more
    assert.ok(!/data-i18n="remote"/.test(html));
});

test('webTimerPath and webTimerLink build the page of each timer', () => {
    for (const timer of OUTPUT_TIMERS) {
        const f = new Function(pageVarLine('OUTPUT_VIEWS') + '\n' + pageFunctionSource('webTimerPath') + '\n' + pageFunctionSource('webTimerLink') +
            '\nreturn { webTimerPath, webTimerLink };')();
        assert.strictEqual(f.webTimerPath(timer), '/presenter.html' + OUTPUT_VIEWS[timer], timer);
        assert.strictEqual(f.webTimerLink(timer, { port: 3000, addresses: ['192.168.1.20', '10.0.0.4'] }, { protocol: 'http:', origin: 'http://localhost:3000' }),
            'http://192.168.1.20:3000/presenter.html' + OUTPUT_VIEWS[timer], timer + ' uses the first address');
        assert.strictEqual(f.webTimerLink(timer, { port: 3000, addresses: [] }, { protocol: 'http:', origin: 'http://localhost:3000' }),
            'http://localhost:3000/presenter.html' + OUTPUT_VIEWS[timer], timer + ' with no address');
        assert.strictEqual(f.webTimerLink(timer, null, { protocol: 'http:', origin: 'http://localhost:3000' }),
            'http://localhost:3000/presenter.html' + OUTPUT_VIEWS[timer], timer + ' with no answer');
    }
});

// the page around the output functions, replaced by fakes: elements with a class list, a recorded electronAPI and fetch
function fakeElement(id) {
    const classes = new Set();
    const el = {
        id, textContent: '', title: '', disabled: false, children: [], attrs: {}, onclick: null,
        classList: {
            add: (c) => classes.add(c),
            remove: (c) => classes.delete(c),
            contains: (c) => classes.has(c),
            toggle: (c, force) => { const on = force === undefined ? !classes.has(c) : !!force; if (on) classes.add(c); else classes.delete(c); return on; },
        },
        setAttribute: (k, v) => { el.attrs[k] = String(v); },
        getAttribute: (k) => el.attrs[k],
        appendChild: (c) => { el.children.push(c); return c; },
    };
    // like the DOM: writing innerHTML replaces the children
    Object.defineProperty(el, 'innerHTML', { get: () => '', set: () => { el.children = []; } });
    return el;
}

function outputHarness(opts) {
    const o = Object.assign({ electron: true, displays: [{ id: 7, index: 1, width: 1920, height: 1080, primary: false }, { id: 3, index: 0, width: 1280, height: 720, primary: true }], status: noMonitors(), settings: {}, fetchAnswer: null, clipboard: true }, opts);
    const I18N = i18nTable();
    const els = {};
    const doc = {
        getElementById: (id) => (els[id] = els[id] || fakeElement(id)),
        createElement: (tag) => fakeElement('<' + tag + '>'),
        addEventListener: () => {},
        querySelectorAll: () => [],
    };
    const calls = [];
    let statusListener = null;
    let displaysListener = null;
    const api = o.electron ? {
        getOutputStatus: () => Promise.resolve(JSON.parse(JSON.stringify(o.status))),
        onOutputStatus: (cb) => { statusListener = cb; },
        onDisplaysChanged: (cb) => { displaysListener = cb; },
        getDisplays: () => Promise.resolve(o.displays),
        openOutput: (timer, kind) => { calls.push(['open', timer, kind]); return Promise.resolve({ ok: true }); },
        closeOutput: (timer, kind) => { calls.push(['close', timer, kind]); return Promise.resolve({ ok: true }); },
        openWebTimer: (timer) => { calls.push(['web', timer]); return Promise.resolve({ ok: true }); },
    } : undefined;
    const fetched = [];
    const fetchApi = (url, init) => {
        fetched.push({ url, init });
        if (o.fetchAnswer) return o.fetchAnswer(url, init);
        if (url === '/api/network') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ port: 3000, addresses: ['192.168.1.20'] }) });
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    };
    const opened = [];
    const copied = [];
    const win = { electronAPI: api, open: (url, target) => { opened.push([url, target]); } };
    const nav = o.clipboard ? { clipboard: { writeText: (text) => { copied.push(text); return Promise.resolve(); } } } : {};
    const spies = { pending: 0 };
    const touched = { presenterDisplayId: true };
    const code = [
        'var currentSettings = settingsRef;',
        'var settingsTouched = touchedRef;',
        'var outputDisplays = [];',
        pageVarLine('OUTPUT_TIMERS'), pageVarLine('OUTPUT_DISPLAY_KEYS'), pageVarLine('OUTPUT_VIEWS'),
        'var outputStatus = normalizeOutputStatus(null);',
        'function renderTimerVisibility() {}',
        OUTPUT_FUNCTIONS.map(pageFunctionSource).join('\n'),
        'return { outputRowView: outputRowView, toggleOutput: toggleOutput, openWebTimerOutput: openWebTimerOutput, copyWebLink: copyWebLink,',
        'selectOutputDisplay: selectOutputDisplay, refreshOutputs: refreshOutputs, renderOutputs: renderOutputs, buildOutputMenu: buildOutputMenu,',
        'toggleOutputMenu: toggleOutputMenu, initOutputs: initOutputs, getStatus: function() { return outputStatus; } };',
    ].join('\n');
    const timers = [];
    const fn = new Function('window', 'document', 'navigator', 'location', 'fetchApi', 'pinQuery', 't', 'setTimeout',
        'settingsRef', 'touchedRef', 'refreshSettingsPending', 'markSettingsDirty', code);
    const page = fn(win, doc, nav, { protocol: 'http:', origin: 'http://localhost:3000' }, fetchApi, () => '?pin=1234',
        (k) => I18N.en[k] || k, (f) => { timers.push(f); return timers.length; }, o.settings, touched,
        () => { spies.pending++; }, () => { spies.pending++; });
    return { page, els, calls, fetched, opened, copied, spies, touched, timers, emit: (s) => statusListener(s), emitDisplays: () => displaysListener(), setDisplays: (d) => { o.displays = d; }, hasDisplaysListener: () => !!displaysListener, hasListener: () => !!statusListener };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

test('outside Electron: Web Timer opens /presenter.html in a new tab, Display and Window stay hidden, nothing throws', async () => {
    const h = outputHarness({ electron: false });
    h.page.initOutputs();
    await tick();
    for (const timer of OUTPUT_TIMERS) {
        assert.ok(h.els['out-' + timer + '-display-group'].classList.contains('hidden'), timer + ' Display hidden');
        assert.ok(h.els['out-' + timer + '-window'].classList.contains('hidden'), timer + ' Window hidden');
        assert.ok(!h.els['out-' + timer + '-web'].classList.contains('hidden'), timer + ' Web Timer visible');
        h.page.openWebTimerOutput(timer);
    }
    assert.deepStrictEqual(h.opened, OUTPUT_TIMERS.map((timer) => ['/presenter.html' + OUTPUT_VIEWS[timer], '_blank']));
    assert.deepStrictEqual(h.calls, [], 'no electronAPI call');
    // the Display and Window buttons do nothing without Electron
    await h.page.toggleOutput('main', 'window');
    assert.deepStrictEqual(h.calls, []);
});

test('in Electron the Web Timer button calls openWebTimer with the timer', () => {
    const h = outputHarness();
    for (const timer of OUTPUT_TIMERS) h.page.openWebTimerOutput(timer);
    assert.deepStrictEqual(h.calls, OUTPUT_TIMERS.map((timer) => ['web', timer]));
    assert.deepStrictEqual(h.opened, [], 'no browser tab');
});

test('Copy link reads GET /api/network and copies http://<first address>:<port>/presenter.html with the right view', async () => {
    for (const timer of OUTPUT_TIMERS) {
        const h = outputHarness();
        await h.page.copyWebLink(timer);
        assert.strictEqual(h.fetched[0].url, '/api/network');
        assert.deepStrictEqual(h.copied, ['http://192.168.1.20:3000/presenter.html' + OUTPUT_VIEWS[timer]], timer);
        const item = h.els['out-' + timer + '-copy'];
        assert.strictEqual(item.textContent, 'Link copied', 'visible feedback');
        // the feedback goes away again
        h.timers.forEach((f) => f());
        assert.strictEqual(item.textContent, 'Copy link', 'the label comes back');
    }
});

test('Copy link falls back to location.origin without addresses or when the request fails, and to a copy command without the clipboard API', async () => {
    const none = outputHarness({ fetchAnswer: () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ port: 3000, addresses: [] }) }) });
    await none.page.copyWebLink('sync');
    assert.deepStrictEqual(none.copied, ['http://localhost:3000/presenter.html?view=sync']);

    const failed = outputHarness({ fetchAnswer: () => Promise.reject(new Error('offline')) });
    await failed.page.copyWebLink('timer2');
    assert.deepStrictEqual(failed.copied, ['http://localhost:3000/presenter.html?view=timer2']);

    // no navigator.clipboard: the page uses a hidden textarea and execCommand
    const text = pageFunctionSource('copyWebLink');
    assert.match(text, /execCommand\('copy'\)/, 'a fallback copy command exists');
    assert.match(text, /navigator\.clipboard/, 'the clipboard API is tried first');
});

test('choosing a monitor in the Display menu saves only that timer key, at once, with the PIN', async () => {
    for (const timer of OUTPUT_TIMERS) {
        const h = outputHarness();
        await h.page.selectOutputDisplay(timer, 7);
        assert.strictEqual(h.fetched.length, 1, 'one request');
        assert.strictEqual(h.fetched[0].url, '/api/settings?pin=1234');
        assert.strictEqual(h.fetched[0].init.method, 'POST');
        assert.deepStrictEqual(JSON.parse(h.fetched[0].init.body), { [OUTPUT_DISPLAY_KEYS[timer]]: 7 }, 'only the key of ' + timer);
        assert.deepStrictEqual(h.calls, [], 'a Display that is closed is not opened');
    }
});

test('choosing a monitor while that Display is open closes it and opens it again', async () => {
    const status = noMonitors();
    status.timer2.display = true;
    const h = outputHarness({ status });
    h.page.initOutputs();
    await tick();
    await h.page.selectOutputDisplay('timer2', 7);
    assert.deepStrictEqual(h.calls, [['close', 'timer2', 'display'], ['open', 'timer2', 'display']], 'close, then open, same timer');
    assert.deepStrictEqual(JSON.parse(h.fetched[h.fetched.length - 1].init.body), { presenter2DisplayId: 7 });

    // another timer's Display being open does not matter
    const other = outputHarness({ status });
    other.page.initOutputs();
    await tick();
    await other.page.selectOutputDisplay('main', 7);
    assert.deepStrictEqual(other.calls, []);

    // a refused save does not touch the open Display
    const refused = outputHarness({ status, fetchAnswer: () => Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({}) }) });
    refused.page.initOutputs();
    await tick();
    await refused.page.selectOutputDisplay('timer2', 7);
    assert.deepStrictEqual(refused.calls, []);
});

test('the Display and Window buttons open or close by the current state', async () => {
    const status = noMonitors();
    status.main.window = true;
    const h = outputHarness({ status });
    h.page.initOutputs();
    await tick();
    await h.page.toggleOutput('main', 'window');
    await h.page.toggleOutput('timer2', 'display');
    await h.page.toggleOutput('sync', 'window');
    assert.deepStrictEqual(h.calls, [['close', 'main', 'window'], ['open', 'timer2', 'display'], ['open', 'sync', 'window']]);
});

test('the row follows getOutputStatus at load and onOutputStatus afterwards', async () => {
    const status = noMonitors();
    status.main.window = true;
    const h = outputHarness({ status });
    h.page.initOutputs();
    await tick();
    assert.ok(h.hasListener(), 'onOutputStatus is registered');
    let main = h.els;
    assert.strictEqual(main['out-main-window'].textContent, 'CLOSE WINDOW', 'loaded state');
    assert.ok(main['out-main-window'].classList.contains('active'));
    assert.strictEqual(main['out-main-display'].disabled, true, 'Display waits while the Window is open');
    assert.ok(main['out-main-display'].title.length > 0, 'and says why');
    assert.strictEqual(main['out-timer2-window'].textContent, 'OPEN WINDOW');
    assert.strictEqual(main['out-timer2-display'].disabled, false, 'external monitor present');

    // an event: the Window closed, the sync Display opened
    const next = noMonitors();
    next.sync.display = true;
    h.emit(next);
    await tick();
    assert.strictEqual(main['out-main-window'].textContent, 'OPEN WINDOW');
    assert.ok(!main['out-main-window'].classList.contains('active'));
    assert.strictEqual(main['out-main-display'].disabled, false);
    assert.strictEqual(main['out-sync-display'].textContent, 'CLOSE DISPLAY');
    assert.strictEqual(main['out-sync-window'].disabled, true);
    assert.strictEqual(main['out-sync-display'].attrs['aria-pressed'], 'true');

    // the monitor menu lists the external monitors only (not the primary), the saved one marked
    h.page.buildOutputMenu('main');
    const menu = main['out-main-display-menu'];
    assert.strictEqual(menu.children.length, 1);
    assert.match(menu.children[0].textContent, /Display 2 — 1920×1080/);
});

test('an output event does not touch the pending Settings', async () => {
    const h = outputHarness({ settings: { presenterDisplayId: 3 } });
    h.page.initOutputs();
    await tick();
    const next = noMonitors();
    next.main.display = true;
    h.emit(next);
    await tick();
    await h.page.toggleOutput('main', 'display');
    h.page.buildOutputMenu('main');
    assert.strictEqual(h.spies.pending, 0, 'refreshSettingsPending and markSettingsDirty were not called');
    assert.deepStrictEqual(h.touched, { presenterDisplayId: true }, 'the touched keys are as they were');
    assert.strictEqual(h.fetched.filter((f) => f.url.indexOf('/api/settings') === 0).length, 0, 'no settings were saved');
    for (const name of ['initOutputs', 'refreshOutputs', 'refreshOutputDisplays', 'renderOutputButton', 'renderOutputs', 'normalizeOutputStatus', 'toggleOutput']) {
        assert.doesNotMatch(pageFunctionSource(name), /refreshSettingsPending|settingsTouched|settingsBaseline|markSettingsDirty|renderApplyBar/, name + ' stays out of the pending state');
    }
});

test('the page registers the output row at load and the Settings select is untouched by it', () => {
    const script = inlineScript();
    assert.match(script, /\n        initOutputs\(\);/, 'initOutputs() runs at load');
    assert.match(pageFunctionSource('applyLanguage'), /renderOutputs\(\)/, 'a language change redraws the row');
    assert.match(pageFunctionSource('populateDisplaySelects'), /refreshOutputDisplays\(\)/, 'the strip menus follow the monitor list');
    assert.doesNotMatch(pageFunctionSource('populateDisplaySelects'), /buildDisplayMenu/);
});

test('a monitor plugged in after the app started enables the Display button without a reload', async () => {
    const h = outputHarness({ displays: [{ id: 3, index: 0, width: 1280, height: 720, primary: true }] });
    h.page.initOutputs();
    await tick();
    assert.ok(h.hasDisplaysListener(), 'onDisplaysChanged is registered');
    assert.strictEqual(h.els['out-main-display'].disabled, true, 'no external monitor yet');
    assert.strictEqual(h.els['out-main-display-caret'].disabled, true);

    h.setDisplays([{ id: 7, index: 1, width: 1920, height: 1080, primary: false }, { id: 3, index: 0, width: 1280, height: 720, primary: true }]);
    h.emitDisplays();
    await tick();
    assert.strictEqual(h.els['out-main-display'].disabled, false, 'the new monitor can be used');
    assert.strictEqual(h.els['out-main-display-caret'].disabled, false);

    h.setDisplays([{ id: 3, index: 0, width: 1280, height: 720, primary: true }]);
    h.emitDisplays();
    await tick();
    assert.strictEqual(h.els['out-main-display'].disabled, true, 'and it goes away again when unplugged');
    assert.strictEqual(h.spies.pending, 0, 'pending Settings are not touched');
});

// --- phase 6: Second Timer settings, on/off switches with the busy lock, timer names ---

const TimerView = require('../public/js/timer-view.js');

// every field the second timer, the names and the switches add: id -> [key, kind]
const PHASE6_FIELDS = {
    'set-main-name': ['mainTimerName', 'text'],
    'set-main-enabled': ['mainTimerEnabled', 'checkbox'],
    'set-timer2-name': ['timer2Name', 'text'],
    'set-timer2-enabled': ['timer2Enabled', 'checkbox'],
    'set-sync-enabled': ['syncEnabled', 'checkbox'],
    'set-timer2-font': ['timer2FontFamily', 'select'],
    'set-timer2-font-custom': ['timer2FontFamily', 'text'],
    'set-timer2-caption-font': ['timer2CaptionFont', 'select'],
    'set-timer2-bg': ['timer2BgColor', 'color'],
    'set-timer2-bg-mode': ['timer2BgMode', 'select'],
    'set-timer2-logo-fit': ['timer2LogoFit', 'select'],
    'set-timer2-bar-x': ['timer2BarX', 'number'],
    'set-timer2-bar-y': ['timer2BarY', 'number'],
    'set-timer2-bar-width': ['timer2BarWidth', 'number'],
    'set-timer2-bar-height': ['timer2BarHeight', 'number'],
    'set-timer2-semaforo-x': ['timer2SemaforoX', 'number'],
    'set-timer2-semaforo-y': ['timer2SemaforoY', 'number'],
    'set-timer2-semaforo-size': ['timer2SemaforoSize', 'number'],
    'set-timer2-clock-x': ['timer2ClockX', 'number'],
    'set-timer2-clock-y': ['timer2ClockY', 'number'],
};

test('SETTINGS_FIELDS has a field for every new key with the limits of the schema', () => {
    const { SETTINGS_FIELDS } = settingsHelpers();
    for (const id of Object.keys(PHASE6_FIELDS)) {
        const [key, kind] = PHASE6_FIELDS[id];
        const f = fieldById(SETTINGS_FIELDS, id);
        const rule = SETTINGS_SCHEMA[key];
        assert.ok(rule, 'the server knows ' + key);
        assert.strictEqual(f.key, key, 'key of ' + id);
        assert.strictEqual(f.kind, kind, 'kind of ' + id);
        if (kind === 'number') {
            assert.strictEqual(f.min, rule.min, 'min of ' + id);
            assert.strictEqual(f.max, rule.max, 'max of ' + id);
        }
        if (id.endsWith('-name')) assert.strictEqual(f.maxLength, rule.maxLength, 'a name takes ' + rule.maxLength + ' characters');
    }
    assert.strictEqual(SETTINGS_SCHEMA.mainTimerName.maxLength, 24);
    assert.deepStrictEqual(fieldById(SETTINGS_FIELDS, 'set-timer2-bg-mode').values, ['color', 'transparent']);
    assert.deepStrictEqual(fieldById(SETTINGS_FIELDS, 'set-timer2-logo-fit').values, ['contain', 'cover', 'fill']);
    // the font works like the one of the main timer: a custom text replaces the select
    assert.strictEqual(fieldById(SETTINGS_FIELDS, 'set-timer2-font').other, 'custom');
    assert.strictEqual(fieldById(SETTINGS_FIELDS, 'set-timer2-font-custom').replaces, 'custom');
    assert.strictEqual(fieldById(SETTINGS_FIELDS, 'set-timer2-caption-font').sameAs, 'timer2FontFamily');
    // the name is not required: an empty name means "the default name"
    assert.ok(!fieldById(SETTINGS_FIELDS, 'set-timer2-name').required);
    // the Second Timer background colour lives in the Background group now
    const second = sectionMarkup('second');
    const bg = second.slice(second.indexOf('data-i18n="background"'));
    assert.ok(bg.indexOf(' id="set-timer2-bg"') > 0 && bg.indexOf(' id="set-timer2-bg"') < bg.indexOf('data-i18n="grp_logo"'),
        'set-timer2-bg sits in the Background group');
    // new fields wait for APPLY like the others: no inline handler other than the marking one
    for (const id of Object.keys(PHASE6_FIELDS)) {
        const tag = html.match(new RegExp('<(?:input|select)\\b[^>]*\\sid="' + id + '"[^>]*>'))[0];
        assert.match(tag, /onchange="(markSettingsDirty|onFontChange|onBgModeChange|onTimer2FontChange|onTimer2BgModeChange)\(this\)"|oninput="markSettingsDirty\(this\)"/, id + ' marks itself pending');
        assert.doesNotMatch(tag, /fetch|api\(/, id + ' posts nothing');
    }
    assert.match(html.match(/<input\b[^>]*\sid="set-main-name"[^>]*>/)[0], /maxlength="24"/, 'the name input stops at 24');
    assert.match(html.match(/<input\b[^>]*\sid="set-timer2-name"[^>]*>/)[0], /maxlength="24"/);
});

test('the Second Timer section has the groups of the Main section with the same i18n keys', () => {
    const second = sectionMarkup('second');
    const main = sectionMarkup('main');
    for (const key of ['background', 'grp_logo', 'grp_messages', 'grp_loading_bar', 'grp_traffic_light', 'grp_clock']) {
        assert.ok(main.includes('data-i18n="' + key + '"'), 'main has ' + key);
        assert.ok(second.includes('data-i18n="' + key + '"'), 'second has ' + key);
    }
    assert.ok(second.includes('data-i18n="grp_general"') && main.includes('data-i18n="grp_general"'), 'both have a General group');
    assert.ok(sectionMarkup('sync').includes(' id="set-sync-enabled"'), 'the sync section has its switch');
    // the page loads the shared module before its own script
    assert.ok(html.indexOf('<script src="/js/timer-view.js"></script>') > 0, 'timer-view.js is loaded');
    assert.ok(html.indexOf('<script src="/js/timer-view.js"></script>') < html.indexOf('<script>'), 'and before the inline script');
    // the preset heading names the timer the presets act on
    assert.match(html, /<div class="card-header"><span data-i18n="custom_quick_presets">[^<]*<\/span> <span id="preset-target" class="card-count"><\/span><\/div>/);
});

// like pageFunctions, with the one-line constants of the page they read
function pageFunctionsWith(vars, ...names) {
    const code = vars.map(pageVarLine).concat(names.map(pageFunctionSource)).join('\n');
    return new Function(code + '\nreturn { ' + names.join(', ') + ' };')();
}

const idleState = () => ({ isRunning: false, timer2: { isRunning: false }, syncTimer: { isRunning: false } });

test('busyTimers names a running timer and one with an output open, and ignores the rest', () => {
    const { busyTimers } = pageFunctionsWith(['ENABLED_KEYS'], 'busyTimers');
    const none = noMonitors();
    // nothing is switched off: nothing is busy, even while everything runs
    const running = { isRunning: true, timer2: { isRunning: true }, syncTimer: { isRunning: true } };
    assert.deepStrictEqual(busyTimers({}, running, none), []);
    assert.deepStrictEqual(busyTimers({ main: true, timer2: true, sync: true }, running, none), [], 'switching on is always allowed');
    // running
    assert.deepStrictEqual(busyTimers({ main: false }, running, none), ['main']);
    assert.deepStrictEqual(busyTimers({ timer2: false }, { isRunning: false, timer2: { isRunning: true }, syncTimer: {} }, none), ['timer2']);
    assert.deepStrictEqual(busyTimers({ sync: false }, { isRunning: false, timer2: {}, syncTimer: { isRunning: true } }, none), ['sync']);
    // idle and closed: free to go
    assert.deepStrictEqual(busyTimers({ main: false, timer2: false, sync: false }, idleState(), none), []);
    // an output open (Display or Window) keeps the timer, whatever it does
    const out = noMonitors();
    out.timer2.display = true;
    out.sync.window = true;
    assert.deepStrictEqual(busyTimers({ main: false, timer2: false, sync: false }, idleState(), out), ['timer2', 'sync']);
    // only the timers being switched off are looked at
    assert.deepStrictEqual(busyTimers({ sync: false }, idleState(), out), ['sync']);
    assert.deepStrictEqual(busyTimers({ timer2: true }, idleState(), out), []);
    // no state yet, no status yet: nothing blocks, nothing throws
    assert.deepStrictEqual(busyTimers({ main: false }, null, undefined), []);
    assert.deepStrictEqual(busyTimers({ timer2: false }, {}, null), []);
});

test('applyEnabledGuard keeps every other change and only drops the blocked switch', () => {
    const { applyEnabledGuard } = pageFunctionsWith(['ENABLED_KEYS'], 'busyTimers', 'applyEnabledGuard');
    const running = { isRunning: false, timer2: { isRunning: true }, syncTimer: { isRunning: false } };
    const patch = { timer2Enabled: false, syncEnabled: false, mainTimerName: 'A', timer2Size: 20 };
    const r = applyEnabledGuard(patch, running, noMonitors());
    assert.deepStrictEqual(r.blocked, ['timer2']);
    assert.deepStrictEqual(r.patch, { syncEnabled: false, mainTimerName: 'A', timer2Size: 20 });
    assert.deepStrictEqual(patch, { timer2Enabled: false, syncEnabled: false, mainTimerName: 'A', timer2Size: 20 }, 'the patch it was given is not changed');
    // nothing blocked: the same changes, nothing listed
    const free = applyEnabledGuard({ timer2Enabled: true, mainTimerName: 'A' }, running, noMonitors());
    assert.deepStrictEqual(free, { patch: { timer2Enabled: true, mainTimerName: 'A' }, blocked: [] });
    // every switch can be blocked at once
    const all = { isRunning: true, timer2: { isRunning: true }, syncTimer: { isRunning: true } };
    const allOff = applyEnabledGuard({ mainTimerEnabled: false, timer2Enabled: false, syncEnabled: false }, all, noMonitors());
    assert.deepStrictEqual(allOff, { patch: {}, blocked: ['main', 'timer2', 'sync'] });
});

// the page around APPLY: real settings helpers and real applySettings/settingsRejected, fakes for the rest
const APPLY_FUNCTIONS = [
    'sameSettingValue', 'parseSettingsField', 'diffSettings', 'settingsBaselineFrom', 'touchedSettingKeys', 'settingsFormValues',
    'settingsFieldById', 'readSettingsRaw', 'readSettingsForm', 'setApplyStatus', 'busyTimers', 'applyEnabledGuard', 'reopenTimers',
    'timerLabel', 'putSwitchesBack', 'settingsApplied', 'settingsRejected', 'applySettings', 't',
];

function applyHarness(opts) {
    const o = Object.assign({
        form: {}, touched: [], settings: {}, lastState: idleState(), outputStatus: noMonitors(), answer: null, lang: 'en',
    }, opts);
    const I18N = i18nTable();
    const fields = inlineScript().match(/\n        var SETTINGS_FIELDS = (\[[\s\S]*?\n        \]);/)[1];
    const els = { 'apply-status': { textContent: '', className: '' } };
    for (const id of Object.keys(o.form)) {
        const v = o.form[id];
        els[id] = typeof v === 'boolean' ? { checked: v, dataset: {} } : { value: v, dataset: {} };
    }
    const doc = { getElementById: (id) => els[id] || null };
    const fetched = [];
    const fetchApi = (url, init) => {
        fetched.push({ url, init });
        if (o.answer) return o.answer(init && init.body ? JSON.parse(init.body) : {});
        const saved = Object.assign(serverDefaults(), o.settings, JSON.parse(init.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(saved) });
    };
    const code = [
        'var SETTINGS_FIELDS = ' + fields + ';',
        'var I18N = I18NRef;',
        'var currentSettings = Object.assign(serverDefaults, settingsRef); currentSettings.language = lang;',
        'var settingsBaseline = settingsBaselineFrom(currentSettings);',
        'var settingsTouched = {}; touchedRef.forEach(function(k) { settingsTouched[k] = true; });',
        'var lastState = lastStateRef; var outputStatus = outputStatusRef;',
        'var pinChange = null; var apiPin = ""; var stagedAudio = {}; var settingsApplying = false; var settingsUpdatesSeen = 0;',
        pageVarLine('ENABLED_KEYS'), pageVarLine('TIMER_FALLBACK_KEYS'), pageVarLine('REOPEN_KEYS'),
        'function pinQuery() { return ""; }',
        'function renderApplyBar() {} function refreshSettingsPending() { refreshed++; } function renderAudioRows() {}',
        'function updatePinControls() {} function applyLanguage() {} function populateSettingsForm() {} function focusSettingsField() {}',
        'function settingsFieldName() { return "x"; } function settingsErrorText() { return "x"; }',
        'function flushStagedAudio() { return Promise.resolve([]); }',
        'var refreshed = 0;',
        APPLY_FUNCTIONS.map(pageFunctionSource).join('\n'),
        'return { applySettings: applySettings, settingsRejected: settingsRejected, reopenTimers: reopenTimers, timerLabel: timerLabel,',
        'touched: function() { return Object.keys(settingsTouched).sort(); }, applying: function() { return settingsApplying; } };',
    ].join('\n');
    const fn = new Function('document', 'fetchApi', 'localStorage', 'TimerView', 'I18NRef', 'serverDefaults', 'settingsRef', 'touchedRef',
        'lastStateRef', 'outputStatusRef', 'lang', code);
    const page = fn(doc, fetchApi, { setItem() {}, removeItem() {} }, TimerView, I18N, serverDefaults(), o.settings, o.touched,
        o.lastState, o.outputStatus, o.lang);
    return { page, els, fetched, status: () => els['apply-status'], I18N };
}

const okAnswer = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });

test('Apply puts a blocked switch back on and says which timer', async () => {
    const h = applyHarness({
        settings: { timer2Name: 'Stage B' },
        form: { 'set-timer2-enabled': false, 'set-main-name': 'Keynote' },
        touched: ['timer2Enabled', 'mainTimerName'],
        lastState: { isRunning: false, timer2: { isRunning: true }, syncTimer: { isRunning: false } },
    });
    await h.page.applySettings();
    assert.strictEqual(h.fetched.length, 1, 'the other change is still sent');
    assert.deepStrictEqual(JSON.parse(h.fetched[0].init.body), { mainTimerName: 'Keynote' }, 'no timer2Enabled in the body');
    assert.match(h.status().textContent, /Stage B/, 'the warning names the timer by its name');
    assert.match(h.status().className, /is-warn/);
    assert.strictEqual(h.els['set-timer2-enabled'].checked, true, 'the switch is on again');
    assert.deepStrictEqual(h.page.touched(), ['mainTimerName'], 'the blocked switch is no longer a change');
    assert.strictEqual(h.page.applying(), false);

    // only the blocked switch: nothing is sent, the warning still shows (default name, then PT)
    const only = applyHarness({
        form: { 'set-timer2-enabled': false }, touched: ['timer2Enabled'],
        lastState: { isRunning: false, timer2: { isRunning: true }, syncTimer: {} },
    });
    await only.page.applySettings();
    assert.strictEqual(only.fetched.length, 0, 'nothing to send');
    assert.match(only.status().textContent, /Second Timer/);
    assert.strictEqual(only.els['set-timer2-enabled'].checked, true);
    const pt = applyHarness({
        lang: 'pt', form: { 'set-sync-enabled': false }, touched: ['syncEnabled'],
    });
    await pt.page.applySettings();
    assert.strictEqual(pt.fetched.length, 1, 'an idle timer with no output is switched off');

    // an output open is as good as running
    const out = noMonitors();
    out.sync.window = true;
    const win = applyHarness({ lang: 'pt', form: { 'set-sync-enabled': false }, touched: ['syncEnabled'], outputStatus: out });
    await win.page.applySettings();
    assert.strictEqual(win.fetched.length, 0);
    assert.match(win.status().textContent, /Sync Externo/, 'the PT name of the timer');
    assert.strictEqual(win.els['set-sync-enabled'].checked, true);
    assert.ok(win.status().textContent !== h.status().textContent);
});

test('a server timer_busy answer is shown with the timer name', async () => {
    // the page thought it was free (stale state); the server says it runs
    const h = applyHarness({
        settings: { timer2Name: 'Stage B' },
        form: { 'set-timer2-enabled': false, 'set-main-name': 'Keynote' },
        touched: ['timer2Enabled', 'mainTimerName'],
        answer: () => Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({ error: 'timer_busy', timer: 'timer2' }) }),
    });
    await h.page.applySettings();
    assert.strictEqual(h.fetched.length, 1);
    assert.match(h.status().textContent, /Stage B/);
    assert.match(h.status().textContent, /^Not applied/, 'the server refused everything');
    assert.match(h.status().className, /is-warn/);
    assert.strictEqual(h.els['set-timer2-enabled'].checked, true, 'the switch is back on');
    assert.deepStrictEqual(h.page.touched(), ['mainTimerName'], 'the other change stays pending');
    // invalid_settings still works as before
    const bad = applyHarness({
        form: { 'set-main-name': 'x' }, touched: ['mainTimerName'],
        answer: () => Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({ error: 'invalid_settings', details: ['invalid value for mainTimerName: too long'] }) }),
    });
    await bad.page.applySettings();
    assert.match(bad.status().textContent, /The server refused: invalid value for mainTimerName/);
    assert.match(bad.status().className, /is-error/);
    // an unknown timer in the answer does not throw and still says it is busy
    const odd = applyHarness({});
    odd.page.settingsRejected({ error: 'timer_busy', timer: 'nope' });
    assert.match(odd.status().className, /is-warn/);
});

test('the reopen notice appears only when the output of that timer is open', async () => {
    const { reopenTimers } = pageFunctionsWith(['REOPEN_KEYS'], 'reopenTimers');
    const none = noMonitors();
    const mainOpen = noMonitors();
    mainOpen.main.window = true;
    const t2Open = noMonitors();
    t2Open.timer2.display = true;
    assert.deepStrictEqual(reopenTimers({ bgMode: 'transparent' }, none), []);
    assert.deepStrictEqual(reopenTimers({ bgMode: 'transparent' }, mainOpen), ['main']);
    assert.deepStrictEqual(reopenTimers({ bgMode: 'transparent' }, t2Open), [], 'the other timer is not affected');
    assert.deepStrictEqual(reopenTimers({ timer2BgMode: 'transparent' }, t2Open), ['timer2']);
    assert.deepStrictEqual(reopenTimers({ timer2BgMode: 'transparent' }, mainOpen), []);
    assert.deepStrictEqual(reopenTimers({ bgColor: '#ffffff', timerX: 10 }, mainOpen), [], 'other changes need no reopening');
    assert.deepStrictEqual(reopenTimers({ bgMode: 'color', timer2BgMode: 'color' }, { main: { display: true }, timer2: { window: true }, sync: {} }), ['main', 'timer2']);
    assert.deepStrictEqual(reopenTimers({ bgMode: 'color' }, undefined), []);

    // through Apply: the notice is added to APPLIED, only for an open output
    const open = applyHarness({ form: { 'set-bg-mode': 'transparent' }, touched: ['bgMode'], outputStatus: mainOpen });
    await open.page.applySettings();
    const I18N = open.I18N;
    assert.strictEqual(I18N.en.out_reopen, 'Reopen the output to apply the new background');
    assert.ok(open.status().textContent.includes(I18N.en.applied), 'it still says applied');
    assert.ok(open.status().textContent.includes(I18N.en.out_reopen), 'and asks to reopen');
    const closed = applyHarness({ form: { 'set-bg-mode': 'transparent' }, touched: ['bgMode'] });
    await closed.page.applySettings();
    assert.strictEqual(closed.status().textContent, I18N.en.applied, 'no notice with the output closed');
    assert.match(closed.status().className, /is-ok/);
    const t2 = applyHarness({ form: { 'set-timer2-bg-mode': 'transparent' }, touched: ['timer2BgMode'], outputStatus: t2Open });
    await t2.page.applySettings();
    assert.ok(t2.status().textContent.includes(I18N.en.out_reopen));
    const wrong = applyHarness({ form: { 'set-timer2-bg-mode': 'transparent' }, touched: ['timer2BgMode'], outputStatus: mainOpen });
    await wrong.page.applySettings();
    assert.strictEqual(wrong.status().textContent, I18N.en.applied, 'the Display of the main timer does not need a reopen');
});

// the strips and the preset label, with fake elements
function visibilityHarness(settings, lang) {
    const I18N = i18nTable();
    const els = {};
    const names = {};
    for (const [which, key] of [['main', 'strip_main'], ['timer2', 'second_timer'], ['sync', 'strip_sync']]) {
        const strip = fakeElement('strip-' + which);
        const name = fakeElement('name-' + which);
        name.textContent = I18N.en[key];
        name.setAttribute('data-i18n', key);
        strip.querySelector = (sel) => (sel === '.strip-name' ? name : null);
        els['strip-' + which] = strip;
        names[which] = name;
    }
    els['preset-target'] = fakeElement('preset-target');
    for (const x of ['main', 'timer2', 'both']) els['msg-target-' + x] = fakeElement('msg-target-' + x);
    const all = () => Object.keys(names).map((k) => names[k]).filter((el) => el.attrs['data-i18n'] !== undefined);
    for (const name of Object.keys(names)) {
        names[name].removeAttribute = (a) => { delete names[name].attrs[a]; };
        names[name].hasAttribute = (a) => names[name].attrs[a] !== undefined;
    }
    const doc = {
        getElementById: (id) => els[id] || null,
        querySelectorAll: (sel) => (sel === '[data-i18n]' ? all() : []),
    };
    const stubs = ['updatePinControls', 'renderApplyBar', 'renderAudioRows', 'updateIndicatorButtons', 'renderOutputs', 'updateStrips', 'renderMonitorSelector'];
    const code = [
        'var I18N = I18NRef; var currentSettings = settingsRef; currentSettings.language = lang; var lastState = null;',
        'var outputStatus = { main: {}, timer2: {}, sync: {} }; var selectedMessageTarget = "main";',
        pageVarLine('TIMER_FALLBACK_KEYS'), pageVarLine('ENABLED_KEYS'),
        stubs.map((n) => 'function ' + n + '() {}').join('\n'),
        ['t', 'busyTimers', 'messageTargetsOffered', 'messageTargetFor', 'messageStatesOf', 'setMessageBadge', 'renderMessageBadges', 'renderMessageTargets',
            'renderTimerVisibility', 'applyLanguage'].map(pageFunctionSource).join('\n'),
        'return { renderTimerVisibility: renderTimerVisibility, applyLanguage: applyLanguage, settings: currentSettings,',
        '  setState: function(s) { lastState = s; }, setOut: function(o) { outputStatus = o; }, target: function() { return selectedMessageTarget; },',
        '  setTarget: function(x) { selectedMessageTarget = x; } };',
    ].join('\n');
    const page = new Function('document', 'TimerView', 'I18NRef', 'settingsRef', 'lang', code)(doc, TimerView, I18N, settings, lang || 'en');
    return { page, els, names };
}

test('renderTimerVisibility hides a switched-off strip and shows the custom name', () => {
    const h = visibilityHarness({ mainTimerName: 'Keynote', timer2Name: '   ', timer2Enabled: false });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(!h.els['strip-main'].classList.contains('hidden'), 'main is on');
    assert.ok(h.els['strip-timer2'].classList.contains('hidden'), 'timer 2 is off: hidden');
    assert.ok(!h.els['strip-sync'].classList.contains('hidden'), 'sync is on (never set)');
    assert.strictEqual(h.names.main.textContent, 'Keynote');
    assert.strictEqual(h.names.timer2.textContent, 'Second Timer', 'a blank name is no name');
    assert.strictEqual(h.names.sync.textContent, 'External Sync');
    assert.strictEqual(h.els['preset-target'].textContent, 'Keynote', 'the presets act on the main timer: its name');
    // a custom name leaves the translation alone, the default keeps its key
    assert.strictEqual(h.names.main.attrs['data-i18n'], undefined);
    assert.strictEqual(h.names.timer2.attrs['data-i18n'], 'second_timer');
    // switching back on shows it again; clearing the name goes back to the default and its key
    Object.assign(h.page.settings, { timer2Enabled: true, mainTimerName: '', timer2Name: 'Stage B' });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(!h.els['strip-timer2'].classList.contains('hidden'));
    assert.strictEqual(h.names.timer2.textContent, 'Stage B');
    assert.strictEqual(h.names.main.textContent, 'Main Timer');
    assert.strictEqual(h.names.main.attrs['data-i18n'], 'strip_main');
    assert.strictEqual(h.els['preset-target'].textContent, 'Main Timer');
    // main and sync switched off too
    Object.assign(h.page.settings, { mainTimerEnabled: false, syncEnabled: false });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(h.els['strip-main'].classList.contains('hidden') && h.els['strip-sync'].classList.contains('hidden'));
    // settings the server has not sent yet: everything shows
    h.page.renderTimerVisibility({});
    assert.ok(!h.els['strip-main'].classList.contains('hidden') && !h.els['strip-sync'].classList.contains('hidden'));
});

test('a custom timer name survives a language change; the default name follows it', () => {
    const h = visibilityHarness({ mainTimerName: 'Keynote', timer2Name: '' }, 'en');
    h.page.applyLanguage();
    assert.strictEqual(h.names.main.textContent, 'Keynote');
    assert.strictEqual(h.names.timer2.textContent, 'Second Timer');
    assert.strictEqual(h.els['preset-target'].textContent, 'Keynote');
    h.page.settings.language = 'pt';
    h.page.applyLanguage();
    assert.strictEqual(h.names.main.textContent, 'Keynote', 'the name the operator typed is not translated');
    assert.strictEqual(h.names.timer2.textContent, 'Timer Secundário', 'the default is');
    assert.strictEqual(h.names.sync.textContent, 'Sync Externo');
    // the preset label shows the default name in the language of the page
    h.page.settings.mainTimerName = '';
    h.page.applyLanguage();
    assert.strictEqual(h.names.main.textContent, 'Timer Principal');
    assert.strictEqual(h.els['preset-target'].textContent, 'Timer Principal');
    // the names are plain text, never markup
    h.page.settings.mainTimerName = '<b>x</b>';
    h.page.applyLanguage();
    assert.strictEqual(h.names.main.textContent, '<b>x</b>');
});

test('the settingsUpdate handler and applyLanguage render the names and the switches', () => {
    assert.match(pageFunctionSource('applyLanguage'), /renderTimerVisibility\(currentSettings\);/);
    const script = inlineScript();
    const start = script.indexOf("socket.on('settingsUpdate'");
    const handler = script.slice(start, script.indexOf('socket.on(', start + 1));
    assert.match(handler, /renderTimerVisibility\(s\);/, 'settingsUpdate shows the names and hides the switched-off strips');
    assert.match(pageFunctionSource('applySettings'), /applyEnabledGuard\(patch, lastState, outputStatus\)/, 'APPLY runs the busy guard');
    assert.match(pageFunctionSource('settingsRejected'), /timer_busy/, 'a timer_busy answer is told apart');
});

test('the new EN and PT texts exist', () => {
    const I18N = i18nTable();
    const keys = ['grp_general', 'name_label', 'timer_on_label', 'timer_on_hint', 'out_reopen', 'apply_timer_busy', 'apply_rejected_busy'];
    for (const lang of ['en', 'pt']) {
        for (const key of keys) assert.ok(typeof I18N[lang][key] === 'string' && I18N[lang][key] !== '', lang + '.' + key + ' exists');
        assert.ok(I18N[lang].apply_timer_busy.includes('{timer}'), lang + ': the busy warning carries the timer name');
        assert.ok(I18N[lang].apply_rejected_busy.includes('{timer}'), lang + ': the refusal carries the timer name');
    }
    assert.notStrictEqual(I18N.en.out_reopen, I18N.pt.out_reopen);
    assert.match(cssRule('#apply-status.is-warn'), /color:\s*var\(--amber\);/, 'the warning is amber like the other markers');
});

// --- phase 6, task 7: secondary strip controls, a logo per timer, messages with a destination ---

function opsHarness(o) {
    o = Object.assign({ settings: {}, confirmAnswer: true, files: null }, o);
    const I18N = i18nTable();
    const els = {};
    const srcWrites = {};
    const make = (id) => {
        const el = fakeElement(id);
        el.value = '';
        el.removeAttribute = (k) => { delete el.attrs[k]; };
        Object.defineProperty(el, 'src', {
            get: () => el.attrs.src || '',
            set: (v) => { el.attrs.src = String(v); srcWrites[id] = (srcWrites[id] || 0) + 1; },
        });
        return el;
    };
    const doc = {
        getElementById: (id) => (els[id] = els[id] || make(id)),
        createElement: (tag) => make('<' + tag + '>'),
    };
    const fetched = [];
    const pending = [];
    const fetchApi = (url, init) => {
        fetched.push({ url, init });
        const response = { ok: !(o.failUrl && o.failUrl.test(url)), status: 200, json: () => Promise.resolve({}) };
        // deferFetch: the answer comes only when the test lets it
        if (o.deferFetch) return new Promise((resolve) => pending.push(() => resolve(response)));
        return Promise.resolve(response);
    };
    class FakeReader {
        readAsDataURL(file) { this.onload({ target: { result: 'data:image/png;base64,' + file.name } }); }
    }
    const names = [
        't', 'timerLabel', 'api', 'postSettingsNow', 'toggleIndicator2', 'toggleClock2', 'timer2Mode', 'updateTimer2Chips', 'updateTimer2Card',
        'nextMessageTarget', 'messageTargetTag', 'messageTargetNames', 'messageStatesOf', 'setMessageBadge', 'updateMessage', 'toggleMessage', 'saveQuickMessage', 'setMessageTarget',
        'messageTargetsOffered', 'messageTargetFor', 'renderMessageTargets', 'renderMessageBadges', 'renderMessageCount', 'renderQuickMessages', 'uploadLogo', 'clearLogo', 'renderLogoPreviews',
    ];
    const code = [
        'var I18N = I18NRef; var currentSettings = settingsRef; var apiPin = "1234"; var lastState = null; var lastMessages = [];',
        'var selectedMessageTarget = "main";',
        pageVarLine('TIMER_FALLBACK_KEYS'), pageVarLine('LOGO_ELEMENTS'),
        'function pinQuery() { return "?pin=1234"; }',
        'var socket = { emit: function() {} };',
        names.map(pageFunctionSource).join('\n'),
        'return { ' + names.join(', ') + ', getTarget: function() { return selectedMessageTarget; }, setLast: function(s) { lastState = s; } };',
    ].join('\n');
    const fn = new Function('document', 'fetchApi', 'confirm', 'FileReader', 'TimerView', 'I18NRef', 'settingsRef', code);
    const page = fn(doc, fetchApi, () => o.confirmAnswer, FakeReader, TimerView, I18N, o.settings);
    return { page, els, fetched, srcWrites, I18N, pending };
}

test('nextMessageTarget cycles main, timer2, both', () => {
    const { nextMessageTarget, messageTargetTag } = pageFunctions('nextMessageTarget', 'messageTargetTag');
    assert.strictEqual(nextMessageTarget('main'), 'timer2');
    assert.strictEqual(nextMessageTarget('timer2'), 'both');
    assert.strictEqual(nextMessageTarget('both'), 'main');
    assert.strictEqual(nextMessageTarget(undefined), 'main', 'an unknown destination starts the cycle again');
    assert.deepStrictEqual(['main', 'timer2', 'both'].map(messageTargetTag), ['A', 'B', 'A+B']);
});

test('the secondary indicator chips post only the timer2 keys and toggle off when pressed again', async () => {
    const h = opsHarness({ settings: { timer2StatusIndicator: 'none', timer2ShowClock: false, statusIndicator: 'bar' } });
    h.page.toggleIndicator2('bar');
    h.page.toggleIndicator2('semaforo');
    h.page.toggleClock2();
    assert.deepStrictEqual(h.fetched.map((f) => [f.url, f.init.method, JSON.parse(f.init.body)]), [
        ['/api/settings?pin=1234', 'POST', { timer2StatusIndicator: 'bar' }],
        ['/api/settings?pin=1234', 'POST', { timer2StatusIndicator: 'semaforo' }],
        ['/api/settings?pin=1234', 'POST', { timer2ShowClock: true }],
    ]);
    // pressed again: off (the active one only); another one switches to that one
    const on = opsHarness({ settings: { timer2StatusIndicator: 'bar', timer2ShowClock: true } });
    on.page.toggleIndicator2('bar');
    on.page.toggleIndicator2('semaforo');
    on.page.toggleClock2();
    assert.deepStrictEqual(on.fetched.map((f) => JSON.parse(f.init.body)),
        [{ timer2StatusIndicator: 'none' }, { timer2StatusIndicator: 'semaforo' }, { timer2ShowClock: false }]);
    // the chips show the saved state, from the state of the server and from a settingsUpdate
    on.page.updateTimer2Chips({ timer2StatusIndicator: 'semaforo', timer2ShowClock: true });
    assert.strictEqual(on.els['btn-bar2'].attrs['aria-pressed'], 'false');
    assert.strictEqual(on.els['btn-semaforo2'].attrs['aria-pressed'], 'true');
    assert.strictEqual(on.els['btn-clock2'].attrs['aria-pressed'], 'true');
    on.page.updateTimer2Card({ settings: { timer2StatusIndicator: 'bar', timer2ShowClock: false }, timer2: { mode: 'countdown', timeLeft: 5 } });
    assert.strictEqual(on.els['btn-bar2'].attrs['aria-pressed'], 'true');
    assert.strictEqual(on.els['btn-semaforo2'].attrs['aria-pressed'], 'false');
    assert.strictEqual(on.els['btn-clock2'].attrs['aria-pressed'], 'false');
});

test('timer2Mode(logo) calls the logo mode', () => {
    const h = opsHarness();
    h.page.timer2Mode('logo');
    assert.strictEqual(h.fetched[0].url, '/api/timer2/mode?set=logo&pin=1234');
    // the button is in the strip and shows when the mode is on
    assert.ok(stripMarkup('strip-timer2').includes("onclick=\"timer2Mode('logo')\" id=\"timer2-mode-logo\""), 'the Logo button sits in the mode group');
    h.page.updateTimer2Card({ timer2: { mode: 'logo', timeLeft: 0 } });
    assert.strictEqual(h.els['timer2-mode-logo'].attrs['aria-pressed'], 'true');
    assert.strictEqual(h.els['timer2-mode-countdown'].attrs['aria-pressed'], 'false');
    h.page.updateTimer2Card({ timer2: { mode: 'countup', countupTime: 3 } });
    assert.strictEqual(h.els['timer2-mode-logo'].attrs['aria-pressed'], 'false');
});

test('uploadLogo for the secondary posts to the timer2 logo', () => {
    const h = opsHarness();
    const input = { files: [{ name: 'AAAA' }], value: 'C:\\fakepath\\a.png' };
    h.page.uploadLogo(input, 'timer2');
    assert.strictEqual(h.fetched.length, 1);
    assert.strictEqual(h.fetched[0].url, '/api/system/logo/upload?timer=timer2&pin=1234');
    assert.strictEqual(h.fetched[0].init.method, 'POST');
    assert.deepStrictEqual(JSON.parse(h.fetched[0].init.body), { image: 'data:image/png;base64,AAAA' });
    assert.strictEqual(input.value, '', 'the same file can be chosen again');
    h.page.uploadLogo({ files: [{ name: 'BBBB' }], value: '' }, 'main');
    assert.strictEqual(h.fetched[1].url, '/api/system/logo/upload?timer=main&pin=1234');
    h.page.uploadLogo({ files: [], value: '' }, 'timer2');
    assert.strictEqual(h.fetched.length, 2, 'no file, no request');
});

test('clearLogo for the secondary calls clear with timer=timer2', () => {
    const h = opsHarness();
    h.page.clearLogo('timer2');
    assert.strictEqual(h.fetched[0].url, '/api/system/logo/clear?timer=timer2&pin=1234');
    h.page.clearLogo('main');
    assert.strictEqual(h.fetched[1].url, '/api/system/logo/clear?timer=main&pin=1234');
    const no = opsHarness({ confirmAnswer: false });
    no.page.clearLogo('timer2');
    assert.deepStrictEqual(no.fetched, [], 'declining the question clears nothing');
});

test('the logo previews are not reassigned when the URL did not change', () => {
    const h = opsHarness();
    h.page.renderLogoPreviews({ logo: { main: 3, timer2: 0 } });
    assert.strictEqual(h.els['logo-img'].attrs.src, '/api/logo/main?v=3');
    assert.ok(!h.els['logo-img'].classList.contains('hidden') && h.els['logo-empty'].classList.contains('hidden'));
    assert.ok(h.els['logo2-img'].classList.contains('hidden') && !h.els['logo2-empty'].classList.contains('hidden'), 'no secondary logo: the empty text');
    assert.strictEqual(h.srcWrites['logo2-img'], undefined, 'an empty logo never loads anything');
    // every stateUpdate comes through here: nothing is written again
    h.page.renderLogoPreviews({ logo: { main: 3, timer2: 0 } });
    h.page.renderLogoPreviews({ logo: { main: 3, timer2: 0 } });
    assert.strictEqual(h.srcWrites['logo-img'], 1);
    // a new version is a new URL; the secondary has its own image
    h.page.renderLogoPreviews({ logo: { main: 4, timer2: 1 } });
    assert.strictEqual(h.srcWrites['logo-img'], 2);
    assert.strictEqual(h.els['logo-img'].attrs.src, '/api/logo/main?v=4');
    assert.strictEqual(h.els['logo2-img'].attrs.src, '/api/logo/timer2?v=1');
    // cleared: the image goes away, the text comes back
    h.page.renderLogoPreviews({ logo: { main: 0, timer2: 1 } });
    assert.strictEqual(h.els['logo-img'].attrs.src, undefined);
    assert.ok(h.els['logo-img'].classList.contains('hidden') && !h.els['logo-empty'].classList.contains('hidden'));
    assert.strictEqual(h.srcWrites['logo2-img'], 1);
    // a state without logo versions (an old server) is no logo
    assert.doesNotThrow(() => h.page.renderLogoPreviews({}));
    // the page does not read the removed logoData any more
    assert.ok(!inlineScript().includes('logoData'), 'no logoData in the page script');
});

test('the message controls send the selected destination', async () => {
    const h = opsHarness();
    h.els['msg-input'] = Object.assign(fakeElement('msg-input'), { value: 'Hello there' });
    h.page.updateMessage();
    await h.page.toggleMessage();
    h.page.saveQuickMessage();
    assert.deepStrictEqual(h.fetched.map((f) => f.url), [
        '/api/message/set?text=Hello%20there&target=main&pin=1234',
        '/api/message/set?text=Hello%20there&target=main&pin=1234',
        '/api/message/toggle?target=main&pin=1234',
        '/api/messages/add?text=Hello%20there&target=main&pin=1234',
    ], 'main is the default destination; SHOW sends the text first and then toggles');
    assert.strictEqual(h.els['msg-input'].value, '', 'a saved message empties the field');
    h.fetched.length = 0;
    h.els['msg-input'].value = 'Wrap up';
    for (const target of ['timer2', 'both']) {
        h.page.setMessageTarget(target);
        assert.strictEqual(h.page.getTarget(), target);
        h.fetched.length = 0;
        h.els['msg-input'].value = 'Wrap up';
        h.page.updateMessage();
        await h.page.toggleMessage();
        h.page.saveQuickMessage();
        assert.deepStrictEqual(h.fetched.map((f) => f.url), [
            '/api/message/set?text=Wrap%20up&target=' + target + '&pin=1234',
            '/api/message/set?text=Wrap%20up&target=' + target + '&pin=1234',
            '/api/message/toggle?target=' + target + '&pin=1234',
            '/api/messages/add?text=Wrap%20up&target=' + target + '&pin=1234',
        ], target);
    }
});

test('choosing a destination marks it and carries the typed text to a timer that is not live', () => {
    const h = opsHarness();
    h.page.setLast({ message: '', showMessage: true, timer2: { message: '', showMessage: false } });
    h.els['msg-input'] = Object.assign(fakeElement('msg-input'), { value: 'Next up' });
    h.page.setMessageTarget('timer2');
    assert.deepStrictEqual(['main', 'timer2', 'both'].map((x) => h.els['msg-target-' + x].attrs['aria-pressed']), ['false', 'true', 'false']);
    assert.deepStrictEqual(h.fetched.map((f) => f.url), ['/api/message/set?text=Next%20up&target=timer2&pin=1234'], 'the text follows to B');
    // Main is on air: looking at it must not overwrite what it shows
    h.fetched.length = 0;
    h.page.setMessageTarget('main');
    assert.deepStrictEqual(h.fetched, []);
    // both, one of them live: nothing is sent either
    h.page.setMessageTarget('both');
    assert.deepStrictEqual(h.fetched, []);
    // an empty field sends nothing
    h.els['msg-input'].value = '';
    h.page.setMessageTarget('timer2');
    assert.deepStrictEqual(h.fetched, []);
});

test('messagesFull renders one destination chip per message and the chip cycles the destination', () => {
    const h = opsHarness();
    const list = [{ text: 'Welcome', target: 'main' }, { text: 'Q and A', target: 'timer2' }, { text: 'Break', target: 'both' }];
    h.page.renderQuickMessages(list);
    const grid = h.els['quick-msgs'];
    assert.strictEqual(grid.children.length, 3);
    const chip = (w) => w.children.find((c) => /msg-dest/.test(c.className));
    const item = (w) => w.children.find((c) => /msg-bank-item/.test(c.className));
    assert.deepStrictEqual(grid.children.map((w) => chip(w).textContent), ['A', 'B', 'A+B']);
    assert.strictEqual(item(grid.children[1]).textContent, '2. Q and A');
    assert.strictEqual(h.els['msg-count'].textContent, '(3/5)');
    assert.ok(!h.els['btn-save-msg'].classList.contains('hidden'));
    assert.ok(/Main Timer/.test(chip(grid.children[0]).title) && /Second Timer/.test(chip(grid.children[2]).title), 'the chip tells the timers by name');
    // a click on the chip moves the message to the next destination and stops there
    let stopped = 0;
    chip(grid.children[0]).onclick({ stopPropagation: () => { stopped++; } });
    chip(grid.children[1]).onclick({ stopPropagation: () => { stopped++; } });
    chip(grid.children[2]).onclick({ stopPropagation: () => { stopped++; } });
    assert.strictEqual(stopped, 3);
    assert.deepStrictEqual(h.fetched.map((f) => f.url), [
        '/api/messages/edit?index=0&target=timer2&pin=1234',
        '/api/messages/edit?index=1&target=both&pin=1234',
        '/api/messages/edit?index=2&target=main&pin=1234',
    ]);
    // the message itself goes where it was saved to go: no target in the request
    h.fetched.length = 0;
    item(grid.children[1]).onclick();
    assert.deepStrictEqual(h.fetched.map((f) => f.url), ['/api/message/trigger?index=1&pin=1234']);
    // five messages: the add button goes away; the rendering replaces the list instead of adding to it
    h.page.renderQuickMessages(list.concat([{ text: 'd', target: 'main' }, { text: 'e', target: 'main' }]));
    assert.strictEqual(grid.children.length, 5);
    assert.ok(h.els['btn-save-msg'].classList.contains('hidden'));
    // the socket events: the full list draws, the strings only count
    const script = inlineScript();
    const full = script.indexOf("socket.on('messagesFull'");
    assert.ok(full >= 0, 'the page listens to messagesFull');
    assert.match(script.slice(full, script.indexOf('socket.on(', full + 1)), /renderQuickMessages\(/);
    const upd = script.indexOf("socket.on('messagesUpdate'");
    assert.ok(upd >= 0, 'the page keeps the messagesUpdate listener');
    const updBody = script.slice(upd, script.indexOf('\n        });', upd));
    assert.doesNotMatch(updBody, /renderQuickMessages\(|createElement/, 'messagesUpdate does not draw the list a second time');
    assert.match(updBody, /renderMessageCount\(/);
});

test('the message badges follow each timer', () => {
    const h = opsHarness();
    h.page.renderMessageBadges({ message: 'x', showMessage: true, timer2: { message: 'y', showMessage: false } });
    assert.strictEqual(h.els['msg-badge-main'].textContent, 'LIVE ON STAGE');
    assert.strictEqual(h.els['msg-badge-main'].className, 'msg-badge badge-live');
    assert.strictEqual(h.els['msg-badge-timer2'].textContent, 'OFF AIR');
    assert.strictEqual(h.els['msg-badge-timer2'].className, 'msg-badge badge-off');
    assert.strictEqual(h.els['btn-msg-toggle'].textContent, 'HIDE MESSAGE', 'the button acts on the selected timer: Main is on air');
    h.page.renderMessageBadges({ showMessage: false, timer2: { showMessage: true } });
    assert.strictEqual(h.els['msg-badge-main'].textContent, 'OFF AIR');
    assert.strictEqual(h.els['msg-badge-timer2'].textContent, 'LIVE ON STAGE');
    assert.strictEqual(h.els['btn-msg-toggle'].textContent, 'SHOW MESSAGE');
    // B selected: its own state; both: hide only when both are on air (the rule of the server)
    h.page.setMessageTarget('timer2');
    h.page.renderMessageBadges({ showMessage: false, timer2: { showMessage: true } });
    assert.strictEqual(h.els['btn-msg-toggle'].textContent, 'HIDE MESSAGE');
    h.page.setMessageTarget('both');
    h.page.renderMessageBadges({ showMessage: false, timer2: { showMessage: true } });
    assert.strictEqual(h.els['btn-msg-toggle'].textContent, 'SHOW MESSAGE');
    h.page.renderMessageBadges({ showMessage: true, timer2: { showMessage: true } });
    assert.strictEqual(h.els['btn-msg-toggle'].textContent, 'HIDE MESSAGE');
    assert.strictEqual(h.els['btn-msg-toggle'].className, 'btn-toggle btn-msg-show');
    // a state without the secondary (an old server) shows it off air
    assert.doesNotThrow(() => h.page.renderMessageBadges({ showMessage: false }));
    // the stateUpdate handler redraws them
    const script = inlineScript();
    const start = script.indexOf("socket.on('stateUpdate'");
    const handler = script.slice(start, script.indexOf('socket.on(', start + 1));
    assert.match(handler, /renderMessageBadges\(s\);/);
    assert.match(handler, /renderLogoPreviews\(s\);/);
    assert.doesNotMatch(handler, /s\.logoData/);
});

test('the strips and cards keep every id the tests and the page rely on', () => {
    const ids = new Set(attributeValues('id'));
    const needed = [
        // Event Logo: one preview, file input, empty text per timer
        'logo-container', 'logo-empty', 'logo-img', 'logo-input', 'logo2-container', 'logo2-empty', 'logo2-img', 'logo2-input',
        'logo-name-main', 'logo-name-timer2',
        // Messaging: destination, the toggle, one badge per timer
        'msg-input', 'btn-msg-toggle', 'msg-target', 'msg-target-main', 'msg-target-timer2', 'msg-target-both',
        'msg-badge-main', 'msg-badge-timer2', 'quick-msgs', 'msg-count', 'btn-save-msg',
        // the Live Monitor keeps its own (task 8 rewrites it)
        'msg-text', 'msg-badge', 'monitor-logo', 'monitor-frame',
        // the secondary strip
        'timer2-mode-logo', 'btn-bar2', 'btn-semaforo2', 'btn-clock2',
    ];
    assert.deepStrictEqual(needed.filter((id) => !ids.has(id)), [], 'ids missing');
    const counts = {};
    for (const id of attributeValues('id')) counts[id] = (counts[id] || 0) + 1;
    assert.deepStrictEqual(Object.keys(counts).filter((id) => counts[id] > 1), [], 'ids that appear more than once');
    // the handlers of the markup
    assert.ok(html.includes("onchange=\"uploadLogo(this, 'main')\"") && html.includes("onchange=\"uploadLogo(this, 'timer2')\""));
    assert.ok(html.includes("onclick=\"clearLogo('main')\"") && html.includes("onclick=\"clearLogo('timer2')\""));
    for (const target of ['main', 'timer2', 'both']) assert.ok(html.includes("onclick=\"setMessageTarget('" + target + "')\""), target);
    // the segment sits before the field, the chips are chip toggles with a name and aria-pressed
    for (const id of ['btn-bar2', 'btn-semaforo2', 'btn-clock2']) {
        const tag = stripMarkup('strip-timer2').match(new RegExp('<button id="' + id + '"[^>]*>'));
        assert.ok(tag && tag[0].includes('class="chip-toggle"') && tag[0].includes('aria-pressed="false"'), id);
    }
});

test('the secondary strip and message texts exist in EN and PT', () => {
    const I18N = i18nTable();
    const keys = ['msg_send_to', 'msg_target_both', 'msg_dest_title', 'clear_logo_confirm'];
    for (const lang of ['en', 'pt']) {
        for (const key of keys) assert.ok(typeof I18N[lang][key] === 'string' && I18N[lang][key] !== '', lang + '.' + key);
        assert.ok(I18N[lang].msg_dest_title.includes('{timers}'), lang + ': the chip title carries the timers');
        assert.ok(I18N[lang].clear_logo_confirm.includes('{timer}'), lang + ': the question carries the timer name');
    }
    assert.notStrictEqual(I18N.en.msg_send_to, I18N.pt.msg_send_to);
});

test('renderTimerVisibility writes the timer names into the logo cards and the destination buttons', () => {
    const I18N = i18nTable();
    const els = {};
    const doc = { getElementById: (id) => (els[id] = els[id] || Object.assign(fakeElement(id), { querySelector: () => null })), querySelectorAll: () => [] };
    const code = [
        'var I18N = I18NRef; var currentSettings = settingsRef; var lastState = null; var outputStatus = null; var selectedMessageTarget = "main";',
        pageVarLine('TIMER_FALLBACK_KEYS'), pageVarLine('ENABLED_KEYS'),
        ['t', 'busyTimers', 'messageTargetsOffered', 'messageTargetFor', 'messageStatesOf', 'setMessageBadge', 'renderMessageBadges', 'renderMessageTargets',
            'renderTimerVisibility'].map(pageFunctionSource).join('\n'),
        'return renderTimerVisibility;',
    ].join('\n');
    const settings = { mainTimerName: 'Keynote', timer2Name: '' };
    const render = new Function('document', 'TimerView', 'I18NRef', 'settingsRef', code)(doc, TimerView, I18N, settings);
    render(settings);
    assert.strictEqual(els['logo-name-main'].textContent, 'Keynote');
    assert.strictEqual(els['logo-name-timer2'].textContent, 'Second Timer');
    assert.strictEqual(els['msg-target-main'].textContent, 'Keynote');
    assert.strictEqual(els['msg-target-timer2'].textContent, 'Second Timer');
    assert.strictEqual(els['msg-target-both'].textContent, I18N.en.msg_target_both);
});

// --- phase 6, task 8: the Live Monitor shows the Main or the Secondary timer ---

// the page around the monitor functions, replaced by fakes (elements with a style and a parent, a recorded localStorage)
function monitorHarness(o) {
    o = Object.assign({ settings: {}, stored: undefined, storageThrows: false, lang: 'en' }, o);
    const I18N = i18nTable();
    const els = {};
    const make = (id) => {
        const el = fakeElement(id);
        el.style = {};
        el.parentNode = null;
        el.value = '';
        el.removeAttribute = (k) => { delete el.attrs[k]; };
        el.appendChild = (c) => { el.children.push(c); c.parentNode = el; return c; };
        el.removeChild = (c) => { el.children = el.children.filter((x) => x !== c); c.parentNode = null; return c; };
        Object.defineProperty(el, 'src', { get: () => el.attrs.src || '', set: (v) => { el.attrs.src = String(v); } });
        return el;
    };
    const doc = {
        getElementById: (id) => {
            if (id === 'monitor-clock') return (doc.getElementById('monitor-frame').children.find((c) => c.id === 'monitor-clock')) || null;
            return (els[id] = els[id] || make(id));
        },
        createElement: (tag) => make('<' + tag + '>'),
    };
    const store = {};
    if (o.stored !== undefined) store.stp_monitor_which = o.stored;
    const storage = {
        getItem: (k) => { if (o.storageThrows) throw new Error('denied'); return k in store ? store[k] : null; },
        setItem: (k, v) => { if (o.storageThrows) throw new Error('denied'); store[k] = String(v); },
    };
    const names = ['t', 'readMonitorWhich', 'monitorWhichFor', 'setMonitorWhich', 'renderMonitorSelector', 'renderMonitor', 'renderMonitorIndicator',
        'tickMonitor', 'clockNow', 'monitorClockText', 'formatTimeDisplay'];
    const code = [
        'var I18N = I18NRef; var currentSettings = settingsRef; currentSettings.language = lang; var lastState = null;',
        'var fits = 0; function fitMonitorTime() { fits++; }',
        pageVarLine('MONITOR_WHICH_KEY'), pageVarLine('TIMER_FALLBACK_KEYS'),
        names.map(pageFunctionSource).join('\n'),
        'var monitorWhich = readMonitorWhich();',
        'return { readMonitorWhich: readMonitorWhich, monitorWhichFor: monitorWhichFor, setMonitorWhich: setMonitorWhich,',
        'renderMonitorSelector: renderMonitorSelector, renderMonitor: renderMonitor, tickMonitor: tickMonitor,',
        'getWhich: function() { return monitorWhich; }, setLast: function(s) { lastState = s; }, settings: currentSettings, fits: function() { return fits; } };',
    ].join('\n');
    const page = new Function('document', 'localStorage', 'TimerView', 'I18NRef', 'settingsRef', 'lang', code)(doc, storage, TimerView, I18N, o.settings, o.lang);
    return { page, els, store, doc, I18N, view: (s) => page.renderMonitor(TimerView.timerView(s, page.getWhich())) };
}

function monitorState(over, settings) {
    return Object.assign({
        mode: 'countdown', isRunning: false, alertLevel: 'normal', timeLeft: 123, initialTime: 600, countupTime: 0, activeTime: 123,
        message: '', showMessage: false, logo: { main: 0, timer2: 0 },
        settings: Object.assign({ colorNormal: '#111111', timer2ColorNormal: '#222222', timer2ColorDanger: '#ff0000', fontFamily: 'MainFont', timer2FontFamily: 'SecFont' }, settings),
        timer2: { mode: 'countdown', timeLeft: 45, initialTime: 60, countupTime: 0, isRunning: true, alertLevel: 'danger', message: '', showMessage: false },
    }, over);
}

test('the monitor shows the main timer by default and the secondary after setMonitorWhich', () => {
    const h = monitorHarness();
    assert.strictEqual(h.page.getWhich(), 'main', 'main is the default');
    const s = monitorState();
    h.page.setLast(s);
    h.view(s);
    assert.strictEqual(h.els['monitor-time'].textContent, '00:02:03');
    assert.strictEqual(h.els['monitor-time'].style.color, '#111111');
    assert.strictEqual(h.els['monitor-time'].style.fontFamily, 'MainFont');
    h.page.setMonitorWhich('timer2');
    assert.strictEqual(h.page.getWhich(), 'timer2');
    assert.strictEqual(h.store.stp_monitor_which, 'timer2', 'the choice is remembered');
    assert.strictEqual(h.els['monitor-time'].textContent, '00:00:45', 'the frame is drawn again at once, from the secondary');
    assert.strictEqual(h.els['monitor-time'].style.color, '#ff0000', 'danger colour of the secondary');
    assert.strictEqual(h.els['monitor-time'].style.fontFamily, 'SecFont');
    assert.ok(!h.els['monitor-time'].classList.contains('hidden'));
    // count-up of the secondary shows its own count-up time, main keeps its agenda behaviour (activeTime)
    h.view(monitorState({ timer2: { mode: 'countup', countupTime: 7, timeLeft: 0, isRunning: true } }));
    assert.strictEqual(h.els['monitor-time'].textContent, '00:00:07');
    assert.strictEqual(h.els['monitor-time'].style.color, '#222222');
    h.page.setMonitorWhich('main');
    h.view(monitorState({ mode: 'agenda', activeTime: 90, agendaTimeLeft: 1795 }));
    assert.strictEqual(h.els['monitor-time'].textContent, '00:01:30', 'main in agenda mode: as before');
    assert.strictEqual(h.els['monitor-time'].style.color, '#111111');
    h.page.setMonitorWhich('bogus');
    assert.strictEqual(h.page.getWhich(), 'main', 'an unknown value changes nothing');
    // a remembered choice is read at load; garbage and a blocked storage fall back to main
    assert.strictEqual(monitorHarness({ stored: 'timer2' }).page.getWhich(), 'timer2');
    assert.strictEqual(monitorHarness({ stored: 'sync' }).page.getWhich(), 'main');
    assert.strictEqual(monitorHarness({ storageThrows: true }).page.getWhich(), 'main');
    const blocked = monitorHarness({ storageThrows: true });
    blocked.page.setMonitorWhich('timer2');
    assert.strictEqual(blocked.page.getWhich(), 'timer2', 'a blocked storage does not stop the switch');
});

test('the monitor takes the secondary background, bar and clock from its own keys', () => {
    const h = monitorHarness();
    const s = monitorState({}, {
        bgColor: '#000011', timer2BgColor: '#223344', statusIndicator: 'semaforo', timer2StatusIndicator: 'bar',
        showClock: false, timer2ShowClock: true, timer2ClockX: 30, timer2ClockY: 10,
    });
    h.view(s);
    assert.strictEqual(h.els['monitor-frame'].style.background, '#000011');
    assert.ok(!h.els['monitor-semaforo'].classList.contains('hidden') && h.els['monitor-bar'].classList.contains('hidden'), 'main: semaforo');
    assert.strictEqual(h.doc.getElementById('monitor-clock'), null, 'main: no clock');
    h.page.setMonitorWhich('timer2');
    h.view(s);
    assert.strictEqual(h.els['monitor-frame'].style.background, '#223344');
    assert.ok(!h.els['monitor-bar'].classList.contains('hidden') && h.els['monitor-semaforo'].classList.contains('hidden'), 'secondary: bar');
    assert.strictEqual(h.els['monitor-bar-fill'].style.width, '75%');
    assert.ok(h.els['monitor-bar-fill'].classList.contains('danger'), 'the bar follows the alert level of the secondary');
    const clock = h.doc.getElementById('monitor-clock');
    assert.ok(clock, 'secondary: clock');
    assert.strictEqual(clock.style.left, '30%');
    assert.strictEqual(clock.style.top, '10%');
    assert.match(clock.textContent, /^\d\d:\d\d:\d\d$/);
    // semaforo of the secondary and a transparent background
    const s2 = monitorState({}, { timer2StatusIndicator: 'semaforo', timer2BgMode: 'transparent', timer2ShowClock: true });
    h.view(s2);
    assert.strictEqual(h.els['monitor-frame'].style.background, 'transparent');
    assert.ok(h.els['ml-red'].classList.contains('on-red'), 'danger: red lamp');
    assert.strictEqual(h.doc.getElementById('monitor-clock').style.left, '96%', 'the default clock position of main');
    // the clock is only drawn over a countdown or a count-up
    h.view(monitorState({ timer2: { mode: 'logo' } }, { timer2ShowClock: true }));
    assert.strictEqual(h.doc.getElementById('monitor-clock'), null, 'no clock over the logo');
    // back to main: the overlay of the secondary is gone
    h.page.setMonitorWhich('main');
    h.view(s);
    assert.strictEqual(h.doc.getElementById('monitor-clock'), null);
});

test('the monitor shows the secondary logo or the test pattern in logo mode', () => {
    const h = monitorHarness();
    h.page.setMonitorWhich('timer2');
    h.view(monitorState({ timer2: { mode: 'logo' }, logo: { main: 2, timer2: 4 } }));
    assert.strictEqual(h.els['monitor-logo'].attrs.src, '/api/logo/timer2?v=4');
    assert.ok(!h.els['monitor-logo'].classList.contains('hidden') && h.els['monitor-time'].classList.contains('hidden'));
    h.view(monitorState({ timer2: { mode: 'logo' }, logo: { main: 2, timer2: 0 } }));
    assert.strictEqual(h.els['monitor-logo'].attrs.src, '/images/testpattern.png', 'no secondary logo: the test pattern, not the main logo');
    h.view(monitorState({ timer2: { mode: 'countdown', timeLeft: 5 }, logo: { main: 2, timer2: 4 } }));
    assert.ok(h.els['monitor-logo'].classList.contains('hidden') && !h.els['monitor-time'].classList.contains('hidden'));
    h.page.setMonitorWhich('main');
    h.view(monitorState({ mode: 'logo', logo: { main: 2, timer2: 4 } }));
    assert.strictEqual(h.els['monitor-logo'].attrs.src, '/api/logo/main?v=2');
    h.view(monitorState({ mode: 'logo' }));
    assert.strictEqual(h.els['monitor-logo'].attrs.src, '/images/testpattern.png');
});

test('the message preview follows the selected timer', () => {
    const h = monitorHarness();
    const s = monitorState({ message: 'Hello A', showMessage: true, timer2: { mode: 'countdown', timeLeft: 5, message: 'Hello B', showMessage: false } });
    h.view(s);
    assert.strictEqual(h.els['msg-text'].textContent, 'Hello A');
    assert.strictEqual(h.els['msg-badge'].textContent, h.I18N.en.live_on_stage);
    assert.match(h.els['msg-badge'].className, /badge-live/);
    h.page.setMonitorWhich('timer2');
    h.view(s);
    assert.strictEqual(h.els['msg-text'].textContent, 'Hello B');
    assert.strictEqual(h.els['msg-badge'].textContent, h.I18N.en.off_air);
    assert.match(h.els['msg-badge'].className, /badge-off/);
    h.view(monitorState({ timer2: { mode: 'countdown', timeLeft: 5 } }));
    assert.strictEqual(h.els['msg-text'].textContent, h.I18N.en.no_message_set, 'no message: the placeholder');
    // the state of the Messaging card badges is not touched by the monitor
    assert.strictEqual(h.els['msg-badge-main'], undefined);
    const body = pageFunctionSource('renderMonitor');
    assert.doesNotMatch(body, /msg-badge-/);
});

test('a switched-off timer cannot stay selected in the monitor', () => {
    const { monitorWhichFor } = new Function('TimerView', pageFunctionSource('monitorWhichFor') + '\nreturn { monitorWhichFor };')(TimerView);
    assert.strictEqual(monitorWhichFor({}, 'main'), 'main');
    assert.strictEqual(monitorWhichFor({}, 'timer2'), 'timer2');
    assert.strictEqual(monitorWhichFor({ timer2Enabled: false }, 'timer2'), 'main');
    assert.strictEqual(monitorWhichFor({ timer2Enabled: false }, 'main'), 'main');
    assert.strictEqual(monitorWhichFor({ mainTimerEnabled: false }, 'main'), 'timer2');
    assert.strictEqual(monitorWhichFor({ mainTimerEnabled: false }, 'timer2'), 'timer2');
    assert.strictEqual(monitorWhichFor({ mainTimerEnabled: false, timer2Enabled: false }, 'main'), 'main', 'with both off nothing moves');
    assert.strictEqual(monitorWhichFor(undefined, 'timer2'), 'timer2', 'settings not here yet: nothing moves');

    const h = monitorHarness({ stored: 'timer2' });
    const s = monitorState({}, { timer2Enabled: false });
    h.page.setLast(s);
    h.view(monitorState({}, { timer2Enabled: true }));
    h.page.renderMonitorSelector({ timer2Enabled: false });
    assert.strictEqual(h.page.getWhich(), 'main', 'the selection moved to main');
    assert.ok(h.els['monitor-which-timer2'].classList.contains('hidden'), 'its button is hidden');
    assert.ok(!h.els['monitor-which-main'].classList.contains('hidden'));
    assert.strictEqual(h.els['monitor-which-main'].attrs['aria-pressed'], 'true');
    assert.strictEqual(h.els['monitor-time'].textContent, '00:02:03', 'the monitor was drawn again from main');
    assert.strictEqual(h.store.stp_monitor_which, 'timer2', 'a forced move is not the choice of the operator');
    // switching it on again shows the button and keeps the selection
    h.page.renderMonitorSelector({});
    assert.ok(!h.els['monitor-which-timer2'].classList.contains('hidden'));
    assert.strictEqual(h.page.getWhich(), 'main');
});

test('the selector buttons use the timer names', () => {
    const h = monitorHarness();
    h.page.renderMonitorSelector({ mainTimerName: 'Keynote', timer2Name: '  ' });
    assert.strictEqual(h.els['monitor-which-main'].textContent, 'Keynote');
    assert.strictEqual(h.els['monitor-which-timer2'].textContent, 'Second Timer', 'a blank name is no name');
    assert.strictEqual(h.els['monitor-which-main'].attrs['aria-pressed'], 'true');
    assert.strictEqual(h.els['monitor-which-timer2'].attrs['aria-pressed'], 'false');
    h.page.setMonitorWhich('timer2');
    assert.strictEqual(h.els['monitor-which-main'].attrs['aria-pressed'], 'false');
    assert.strictEqual(h.els['monitor-which-timer2'].attrs['aria-pressed'], 'true');
    const pt = monitorHarness({ lang: 'pt' });
    pt.page.renderMonitorSelector({ timer2Name: 'Palco B' });
    assert.strictEqual(pt.els['monitor-which-main'].textContent, 'Timer Principal');
    assert.strictEqual(pt.els['monitor-which-timer2'].textContent, 'Palco B');
    // names are plain text
    h.page.renderMonitorSelector({ mainTimerName: '<b>x</b>' });
    assert.strictEqual(h.els['monitor-which-main'].textContent, '<b>x</b>');

    // the markup: a group in the card header with the two buttons
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    const group = html.match(/<div class="seg" id="monitor-which"[^>]*>([\s\S]*?)<\/div>/);
    assert.ok(group, 'the #monitor-which segment exists');
    assert.match(group[0], /role="group"/);
    assert.match(group[0], /data-i18n-label="monitor_which_label"/);
    assert.match(group[1], /<button id="monitor-which-main" onclick="setMonitorWhich\('main'\)" aria-pressed="true">/);
    assert.match(group[1], /<button id="monitor-which-timer2" onclick="setMonitorWhich\('timer2'\)" aria-pressed="false">/);
    assert.ok(html.indexOf('id="monitor-which"') < html.indexOf('id="monitor-frame"'), 'it sits above the frame');
    for (const lang of ['en', 'pt']) {
        assert.ok(typeof h.I18N[lang].monitor_which_label === 'string' && h.I18N[lang].monitor_which_label !== '', lang + '.monitor_which_label');
    }
    assert.notStrictEqual(h.I18N.en.monitor_which_label, h.I18N.pt.monitor_which_label);
});

test('the stateUpdate handler draws the monitor through renderMonitor and the tick follows the selection', () => {
    const script = inlineScript();
    const start = script.indexOf("socket.on('stateUpdate'");
    const handler = script.slice(start, script.indexOf('socket.on(', start + 1));
    assert.match(handler, /renderMonitor\(TimerView\.timerView\(s, monitorWhich\)\);/);
    assert.doesNotMatch(handler, /monitor-time|monitor-frame|monitor-clock|renderMonitorIndicator|msg-text|msg-badge'/, 'no inline monitor code is left in the handler');
    assert.match(pageFunctionSource('applyLanguage'), /renderMonitorSelector\(currentSettings\);/);
    assert.match(script.slice(script.indexOf("socket.on('settingsUpdate'")), /applyLanguage\(\);/);

    // the 1 s tick: time of day and the clock overlay of the selected timer
    const h = monitorHarness();
    const s = monitorState({ mode: 'countdown' }, { timer2ShowClock: true });
    s.timer2.mode = 'timeofday';
    h.page.setLast(s);
    h.view(s);
    assert.strictEqual(h.els['monitor-time'].textContent, '00:02:03');
    h.page.tickMonitor();
    assert.strictEqual(h.els['monitor-time'].textContent, '00:02:03', 'main is a countdown: the tick leaves its time alone');
    h.page.setMonitorWhich('timer2');
    h.els['monitor-time'].textContent = 'stale';
    h.page.tickMonitor();
    assert.match(h.els['monitor-time'].textContent, /^\d\d:\d\d:\d\d$/, 'the secondary in time-of-day mode is refreshed by the tick');
    const s3 = monitorState({ mode: 'timeofday' }, { showClock: true, timer2ShowClock: true });
    h.page.setMonitorWhich('main');
    h.page.setLast(s3);
    h.view(s3);
    assert.strictEqual(h.doc.getElementById('monitor-clock'), null, 'no clock over the time of day');
    const s4 = monitorState({}, { showClock: true });
    h.page.setLast(s4);
    h.view(s4);
    const clock = h.doc.getElementById('monitor-clock');
    clock.textContent = 'stale';
    h.page.tickMonitor();
    assert.match(clock.textContent, /^\d\d:\d\d:\d\d$/, 'the tick refreshes the clock overlay');
});

// --- fix pass after the final review of phase 6 ---

const nextTick = () => new Promise((resolve) => setImmediate(resolve));
const messageUrls = (h) => h.fetched.map((f) => f.url.replace('&pin=1234', '').replace('/api/message/', ''));

test('fix I-1b: a strip whose timer runs or has an output open stays visible although its switch is off', () => {
    const h = visibilityHarness({ mainTimerEnabled: false, timer2Enabled: false, syncEnabled: false });
    const hidden = (which) => h.els['strip-' + which].classList.contains('hidden');
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(hidden('main') && hidden('timer2') && hidden('sync'), 'idle and switched off: hidden');

    // another client posted the switch while the timer runs
    h.page.setState({ isRunning: true, timer2: { isRunning: false }, syncTimer: { isRunning: false } });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(!hidden('main'), 'Main runs: its controls stay');
    assert.ok(hidden('timer2') && hidden('sync'));
    h.page.setState({ isRunning: false, timer2: { isRunning: true }, syncTimer: { isRunning: true } });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(hidden('main'), 'stopped again: it goes away');
    assert.ok(!hidden('timer2') && !hidden('sync'));

    // an open Display or Window keeps it too (a Web Timer is not an Electron output)
    h.page.setState({ isRunning: false, timer2: { isRunning: false }, syncTimer: { isRunning: false } });
    h.page.setOut({ main: { display: false, window: false }, timer2: { display: true, window: false }, sync: { display: false, window: true } });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(hidden('main') && !hidden('timer2') && !hidden('sync'));
    h.page.setOut({ main: {}, timer2: {}, sync: {} });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(hidden('main') && hidden('timer2') && hidden('sync'), 'closed: hidden');

    // a switch that is on never hides, and a missing state or output status is no output
    h.page.renderTimerVisibility({});
    assert.ok(!hidden('main') && !hidden('timer2') && !hidden('sync'));
    h.page.setState(null);
    h.page.setOut(null);
    assert.doesNotThrow(() => h.page.renderTimerVisibility(h.page.settings));
    assert.ok(hidden('main'));
});

test('fix I-1b: the strips are drawn again when the state or the output status changes', () => {
    const script = inlineScript();
    const start = script.indexOf("socket.on('stateUpdate'");
    const handler = script.slice(start, script.indexOf('socket.on(', start + 1));
    assert.match(handler, /renderTimerVisibility\(/, 'a running timer brings its strip back');
    const init = pageFunctionSource('initOutputs');
    const cb = init.slice(init.indexOf('api.onOutputStatus('), init.indexOf('// a monitor plugged'));
    assert.match(cb, /renderTimerVisibility\(/, 'an output event does too');
});

test('fix I-6: messageTargetFor never returns a switched-off timer', () => {
    const { messageTargetFor } = new Function('TimerView', ['messageTargetsOffered', 'messageTargetFor'].map(pageFunctionSource).join('\n') + '\nreturn { messageTargetFor };')(TimerView);
    for (const cur of ['main', 'timer2', 'both']) {
        assert.strictEqual(messageTargetFor({}, cur), cur, 'both on: unchanged');
        assert.strictEqual(messageTargetFor(undefined, cur), cur, 'no settings yet: unchanged');
    }
    // Main off: Secondary is the only option
    for (const cur of ['main', 'timer2', 'both']) assert.strictEqual(messageTargetFor({ mainTimerEnabled: false }, cur), 'timer2', 'main off, ' + cur);
    // Secondary off: Main is the only option
    for (const cur of ['main', 'timer2', 'both']) assert.strictEqual(messageTargetFor({ timer2Enabled: false }, cur), 'main', 'timer2 off, ' + cur);
    // the sync timer has no messages
    assert.strictEqual(messageTargetFor({ syncEnabled: false }, 'both'), 'both');
    // both off: nothing moves (the same rule as the monitor)
    for (const cur of ['main', 'timer2', 'both']) assert.strictEqual(messageTargetFor({ mainTimerEnabled: false, timer2Enabled: false }, cur), cur);
});

test('fix I-6: renderTimerVisibility moves "Send to" off a switched-off timer and hides the buttons that no longer apply', () => {
    const h = visibilityHarness({});
    const hidden = (x) => h.els['msg-target-' + x].classList.contains('hidden');
    const pressed = (x) => h.els['msg-target-' + x].attrs['aria-pressed'];
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(!hidden('main') && !hidden('timer2') && !hidden('both'), 'both on: all three');
    assert.strictEqual(h.page.target(), 'main');

    // the operator runs the secondary only: after a reload "Send to" must not be on Main
    Object.assign(h.page.settings, { mainTimerEnabled: false });
    h.page.renderTimerVisibility(h.page.settings);
    assert.strictEqual(h.page.target(), 'timer2');
    assert.ok(hidden('main') && !hidden('timer2') && hidden('both'), 'only the Secondary is offered');
    assert.deepStrictEqual(['main', 'timer2', 'both'].map(pressed), ['false', 'true', 'false']);

    // back on: all buttons again, the selection stays where it is
    Object.assign(h.page.settings, { mainTimerEnabled: true });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(!hidden('main') && !hidden('timer2') && !hidden('both'));
    assert.strictEqual(h.page.target(), 'timer2');

    // A + B selected and the Secondary goes off: it becomes the remaining one
    h.page.setTarget('both');
    Object.assign(h.page.settings, { timer2Enabled: false });
    h.page.renderTimerVisibility(h.page.settings);
    assert.strictEqual(h.page.target(), 'main');
    assert.ok(!hidden('main') && hidden('timer2') && hidden('both'));
    assert.strictEqual(pressed('main'), 'true');
    assert.strictEqual(pressed('both'), 'false');

    // the SHOW button follows the new destination
    const btn = h.els['btn-msg-toggle'] = Object.assign(fakeElement('btn-msg-toggle'), { textContent: '' });
    h.page.setState({ showMessage: true, timer2: { showMessage: false } });
    h.page.setTarget('timer2');
    Object.assign(h.page.settings, { timer2Enabled: false });
    h.page.renderTimerVisibility(h.page.settings);
    assert.strictEqual(h.page.target(), 'main');
    assert.strictEqual(btn.textContent, 'HIDE MESSAGE', 'Main is on air: the button hides it');

    // both off: the buttons stay as they are
    Object.assign(h.page.settings, { mainTimerEnabled: false, timer2Enabled: false });
    h.page.renderTimerVisibility(h.page.settings);
    assert.ok(!hidden('main') && !hidden('timer2') && !hidden('both'));
});

test('fix I-6: renderTimerVisibility draws the destination buttons', () => {
    // the ids the renderer relies on are in the page
    for (const id of ['msg-target-main', 'msg-target-timer2', 'msg-target-both']) assert.ok(html.includes('id="' + id + '"'), id);
    assert.match(pageFunctionSource('renderTimerVisibility'), /renderMessageTargets\(settings\)/);
});

test('fix I-2: SHOW sends the typed text to the destination first, and toggles only after the answer', async () => {
    const h = opsHarness({ deferFetch: true });
    h.els['msg-input'] = Object.assign(fakeElement('msg-input'), { value: 'Wrap up' });
    // the case of the review: A is on air with "Wrap up", B holds an old text that nobody sees
    h.page.setLast({ message: 'Wrap up', showMessage: true, timer2: { message: 'Old for B', showMessage: false } });
    h.page.setMessageTarget('both');
    assert.deepStrictEqual(h.fetched, [], 'choosing A + B while A is live sends nothing');
    h.page.toggleMessage();
    assert.deepStrictEqual(messageUrls(h), ['set?text=Wrap%20up&target=both'], 'the text goes first');
    await nextTick();
    assert.strictEqual(h.fetched.length, 1, 'the toggle waits for the answer of the set');
    h.pending.shift()();
    await nextTick();
    assert.deepStrictEqual(messageUrls(h), ['set?text=Wrap%20up&target=both', 'toggle?target=both']);
});

test('fix I-2: SHOW on a single destination and on B sends the text first too', async () => {
    for (const target of ['main', 'timer2']) {
        const h = opsHarness();
        h.els['msg-input'] = Object.assign(fakeElement('msg-input'), { value: 'Quick one' });
        h.page.setLast({ message: 'An hour old', showMessage: false, timer2: { message: 'An hour old', showMessage: false } });
        h.page.setMessageTarget(target);
        h.fetched.length = 0;
        await h.page.toggleMessage();
        assert.deepStrictEqual(messageUrls(h), ['set?text=Quick%20one&target=' + target, 'toggle?target=' + target], target);
    }
});

test('fix I-2: hiding does not overwrite the text of a timer that is on air, and an empty field sends no text', async () => {
    const h = opsHarness();
    h.els['msg-input'] = Object.assign(fakeElement('msg-input'), { value: 'Something else typed' });
    h.page.setLast({ message: 'On air A', showMessage: true, timer2: { message: 'On air B', showMessage: true } });
    h.page.setMessageTarget('both');
    h.fetched.length = 0;
    await h.page.toggleMessage();
    assert.deepStrictEqual(messageUrls(h), ['toggle?target=both'], 'both on air: the button hides, nothing is rewritten');
    h.fetched.length = 0;
    h.page.setMessageTarget('timer2');
    await h.page.toggleMessage();
    assert.deepStrictEqual(messageUrls(h), ['toggle?target=timer2'], 'B on air: hide only');
    // nothing typed: the stored text is what there is
    h.els['msg-input'].value = '';
    h.page.setLast({ message: '', showMessage: false, timer2: { message: 'Stored', showMessage: false } });
    h.fetched.length = 0;
    await h.page.toggleMessage();
    assert.deepStrictEqual(messageUrls(h), ['toggle?target=timer2']);
});

test('fix I-2: a refused text is not followed by a toggle', async () => {
    const h = opsHarness({ failUrl: /message\/set/ });
    h.els['msg-input'] = Object.assign(fakeElement('msg-input'), { value: 'Wrap up' });
    h.page.setLast({ message: '', showMessage: false, timer2: { message: '', showMessage: false } });
    await h.page.toggleMessage();
    assert.deepStrictEqual(messageUrls(h), ['set?text=Wrap%20up&target=main'], 'a stale text must not go on air');
});

function tutorialText() {
    const src = inlineScript().match(/var TUTORIAL_TEXT = (\{[\s\S]*?^\s*\});/m);
    assert.ok(src, 'expected a "var TUTORIAL_TEXT = {...};" object in the script');
    return new Function('return ' + src[1] + ';')();
}

test('fix m1: the tutorial describes the Output row and names no removed button', () => {
    const I18N = i18nTable();
    const tutorial = tutorialText();
    for (const lang of ['en', 'pt']) {
        const text = tutorial[lang].join('');
        for (const gone of ['EXTERNAL DISPLAY', 'ECRÃ EXTERNO', 'REMOTE', 'REMOTO']) {
            assert.ok(!new RegExp('<b>[^<]*' + gone + '[^<]*</b>').test(text), lang + ': the button ' + gone + ' does not exist any more');
        }
        // the buttons it names are the ones of the Output row, with the labels of that language
        for (const key of ['strip_output', 'out_open_display', 'out_open_window', 'out_web_timer']) {
            assert.ok(text.includes('<b>' + I18N[lang][key] + '</b>'), lang + ': ' + key);
        }
    }
});

test('fix m2: the unused grp_format text is gone from EN and PT', () => {
    const I18N = i18nTable();
    assert.ok(!('grp_format' in I18N.en) && !('grp_format' in I18N.pt));
    assert.ok(!inlineScript().includes('grp_format') && !html.includes('grp_format'), 'nothing refers to it');
});
