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
            'sync-config', 'sync-provider', 'sync-resolume-fields', 'sync-pixera-fields',
            'sync-http-fields', 'sync-osc-fields', 'sync-test-result',
        ],
        calls: ["syncCmd('now')", 'syncTest()'],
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
