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
    const src = inlineScript().match(/var I18N = (\{[\s\S]*?^\s*\});/m);
    assert.ok(src, 'expected a "var I18N = {...};" object in the script');
    const I18N = new Function('return ' + src[1] + ';')();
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
