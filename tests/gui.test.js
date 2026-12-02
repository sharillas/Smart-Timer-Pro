// tests/gui.test.js
// Static guard tests for the operator window (public/index.html).
// The fixture lists every id="..." of public/index.html at v3.0.1 (commit f9aeb51).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const V301_IDS = require('./fixtures/ids-v3.0.1.json');

// ids of v3.0.1 that the new operator window drops on purpose
const REMOVED_IDS = ['divider-grid'];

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
    const keys = attributeValues('data-i18n').concat(attributeValues('data-i18n-ph'));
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
            'btn-presenter', 'display-menu',
        ],
        calls: ["api('reset')", 'addTime(60)', 'addTime(-60)', 'toggleDisplayMenu(event)', "window.open('/remote.html', '_blank')"],
    },
    'strip-timer2': {
        ids: [
            'timer2-time', 'timer2-status', 'strip-timer2-badge', 'strip-timer2-progress',
            'timer2-mode-countdown', 'timer2-mode-countup', 'timer2-mode-timeofday',
            'timer2-input', 'timer2-display', 'btn-timer2-presenter',
        ],
        calls: [
            'timer2Set()', "timer2Cmd('start')", "timer2Cmd('pause')", "timer2Cmd('reset')",
            "timer2Cmd('add?sec=60')", "timer2Cmd('add?sec=-60')",
        ],
    },
    'strip-sync': {
        ids: [
            'sync-time', 'sync-status', 'strip-sync-progress',
            'btn-sync-follow', 'sync-display', 'btn-sync-presenter',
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
        ],
        calls: ["clearAudio('end')", "clearAudio('warning')", "clearAudio('danger')"],
    },
    second: {
        ids: [
            'set-timer2-seconds', 'set-timer2-hours',
            'set-timer2-x', 'set-timer2-y', 'set-timer2-size',
            'set-timer2-bg', 'set-timer2-color-normal', 'set-timer2-color-warning',
            'set-timer2-color-danger', 'set-timer2-color-expired',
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
    // nothing but the status and the button: the bar closes right before </aside>
    const rest = tail
        .replace(/<div id="apply-status"[^>]*><\/div>/, '')
        .replace(/<button id="btn-apply-settings"[^>]*>[^<]*<\/button>/, '');
    assert.match(rest, /^<div class="apply-bar">\s*<\/div>\s*$/, 'the apply bar holds only the status and the button and is the last child');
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

test('sync groups that are not the active source are locked (finding A)', () => {
    const sync = sectionMarkup('sync');
    for (const p of SYNC_SOURCES) {
        const start = sync.indexOf('data-sync-provider="' + p + '"');
        assert.ok(start >= 0, 'group of source ' + p);
        const next = sync.indexOf('<div class="setting-group"', start);
        const group = sync.slice(start, next < 0 ? sync.length : next);
        const fields = group.match(/<(?:input|select)\b[^>]*>/g) || [];
        assert.ok(fields.length > 0, 'group ' + p + ' has fields');
        // before the settings arrive no source is active, so the markup starts locked
        assert.deepStrictEqual(fields.filter((f) => !/\sdisabled(\s|>)/.test(f)), [],
            'fields of group ' + p + ' that are not disabled in the markup');
        assert.strictEqual((group.match(/data-i18n="sync_locked_hint"/g) || []).length, 1,
            'group ' + p + ' has one hint line');
    }
    const I18N = i18nTable();
    assert.strictEqual(I18N.en.sync_locked_hint, 'Select this source in Active Source to edit.');
    assert.strictEqual(I18N.pt.sync_locked_hint, 'Escolha esta fonte em Fonte ativa para editar.');
    const mark = functionBody('markSyncActiveGroup');
    assert.match(mark, /\.disabled = !active/, 'markSyncActiveGroup enables the active group and disables the others');
    assert.match(functionBody('onSyncProviderChange'), /markSyncActiveGroup\(/, 'a change of source updates the groups');
    assert.match(functionBody('populateSyncSettings'), /markSyncActiveGroup\(/, 'settings from the server update the groups');
    // what is sent to the server did not change: only the fields of the selected source
    const save = functionBody('saveSyncSettings');
    assert.match(save, /var patch = \{ syncProvider: provider \};/, 'saveSyncSettings still starts from the selected source');
    assert.strictEqual((save.match(/patch\.\w+ = /g) || []).length, 15, 'saveSyncSettings sends the same fields as before');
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
    assert.match(handler, /fitMonitorTime\(\);/, 'the time is fitted on each state update');
    assert.match(script, /ResizeObserver\(fitMonitorTime\)/, 'the time is fitted again when the panel changes width');
});

test('APPLY spans the apply bar (finding E)', () => {
    const bar = cssRule('.apply-bar');
    assert.match(bar, /flex-direction:\s*column;/, 'status and button are stacked');
    assert.match(bar, /align-items:\s*stretch;/, 'children take the full width');
    assert.match(cssRule('.apply-bar .btn-primary'), /width:\s*100%;/, 'APPLY is as wide as the bar');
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
