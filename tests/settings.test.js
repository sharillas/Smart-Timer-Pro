// tests/settings.test.js
// Unit tests for lib/settings-schema.js (the rules every setting has to follow before the
// server stores it). Nothing here starts the server.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const { SETTINGS_SCHEMA, validateSettingsPatch, migrateSavedSettings } = require('../lib/settings-schema');

const ROOT = path.join(__dirname, '..');

// the keys of the default `settings` object, read from server.js as text (requiring server.js
// would start the server)
function defaultSettingKeys() {
    const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8').replace(/\r\n/g, '\n');
    const block = src.match(/^let settings = \{\n([\s\S]*?)^\};/m);
    assert.ok(block, 'expected a "let settings = {...};" object in server.js');
    const keys = [];
    block[1].split('\n').forEach((line) => {
        const m = line.match(/^ {4}([A-Za-z_$][\w$]*):/);
        if (m) keys.push(m[1]);
    });
    return keys;
}

test('every default setting has a schema rule', () => {
    const keys = defaultSettingKeys();
    assert.ok(keys.length > 60, 'expected the whole default object, got ' + keys.length + ' keys');
    assert.ok(keys.includes('fontFamily') && keys.includes('customPresets'), 'first and last default keys');
    const missing = keys.filter((k) => !Object.prototype.hasOwnProperty.call(SETTINGS_SCHEMA, k));
    assert.deepStrictEqual(missing, []);
});

test('accepts zero and coerces numeric strings', () => {
    let r = validateSettingsPatch({ timerX: 0 });
    assert.deepStrictEqual(r.errors, []);
    assert.strictEqual(r.value.timerX, 0);

    r = validateSettingsPatch({ timerX: '0' });
    assert.deepStrictEqual(r.errors, []);
    assert.strictEqual(r.value.timerX, 0);

    r = validateSettingsPatch({ syncPort: '8080', flashTimes: '6' });
    assert.deepStrictEqual(r.errors, []);
    assert.deepStrictEqual(r.value, { syncPort: 8080, flashTimes: 6 });
});

test('rejects unknown keys', () => {
    const r = validateSettingsPatch({ prestartLabel: 'STARTS IN', timerX: 10 });
    assert.deepStrictEqual(r.errors, ['unknown setting: prestartLabel']);
    assert.deepStrictEqual(r.value, { timerX: 10 });

    // a key that only exists on Object.prototype is not a setting
    const proto = validateSettingsPatch(JSON.parse('{"__proto__": {"x": 1}, "toString": "x"}'));
    assert.strictEqual(proto.errors.length, 2);
    assert.deepStrictEqual(Object.keys(proto.value), []);
});

test('rejects out-of-range and wrong types', () => {
    const r = validateSettingsPatch({ timerX: 500, showHours: 'yes', colorNormal: 'red', flashTimes: 7 });
    assert.strictEqual(r.errors.length, 4);
    ['timerX', 'showHours', 'colorNormal', 'flashTimes'].forEach((k, i) => {
        assert.ok(r.errors[i].startsWith('invalid value for ' + k + ': '), r.errors[i]);
    });
    assert.deepStrictEqual(r.value, {});

    // not numbers at all
    ['', '  ', 'abc', '12px', null, true, [], {}, NaN, Infinity].forEach((v) => {
        const bad = validateSettingsPatch({ timerX: v });
        assert.strictEqual(bad.errors.length, 1, 'timerX ' + JSON.stringify(v) + ' should be rejected');
        assert.ok(!('timerX' in bad.value));
    });
    // an integer rule refuses fractions, a patch that is not an object is refused whole
    assert.strictEqual(validateSettingsPatch({ oscPort: 9000.5 }).errors.length, 1);
    assert.strictEqual(validateSettingsPatch({ oscPort: 0 }).errors.length, 1);
    assert.strictEqual(validateSettingsPatch(['timerX']).errors.length, 1);
    assert.strictEqual(validateSettingsPatch(null).errors.length, 1);
});

test('empty apiPin is valid', () => {
    let r = validateSettingsPatch({ apiPin: '' });
    assert.deepStrictEqual(r.errors, []);
    assert.strictEqual(r.value.apiPin, '');

    r = validateSettingsPatch({ apiPin: '1234' });
    assert.deepStrictEqual(r.errors, []);
    assert.strictEqual(r.value.apiPin, '1234');

    // a number would never match the PIN that arrives as text in the request
    assert.strictEqual(validateSettingsPatch({ apiPin: 1234 }).errors.length, 1);
});

test('accepts the shapes the app sends', () => {
    const r = validateSettingsPatch({
        flashTimes: 'infinite',
        presenterDisplayId: null,
        presenter2DisplayId: 2528732444,
        visualPresets: [null, { name: 'Slot 2', bgMode: 'color', timerSize: 22 }, null, null],
        hotkeys: { toggle: 'Space', reset: 'KeyR', message: 'KeyM' },
        customPresets: [{ label: '45m', seconds: 2700 }],
        agenda: [{ name: 'Opening', seconds: 300 }],
        syncTarget: 'selected',
        syncWindowX: -1280,
        fontFamily: "'My Font', monospace",
        language: 'pt',
    });
    assert.deepStrictEqual(r.errors, []);
    assert.strictEqual(Object.keys(r.value).length, 11);
    assert.strictEqual(r.value.presenterDisplayId, null);

    // null is only valid where the rule says so
    assert.strictEqual(validateSettingsPatch({ timerX: null }).errors.length, 1);
    assert.strictEqual(validateSettingsPatch({ visualPresets: [1, 2, 3, 4, 5] }).errors.length, 1);
    assert.strictEqual(validateSettingsPatch({ hotkeys: ['Space'] }).errors.length, 1);
});

test('the presenter window position and size accept a number or null', () => {
    ['presenterWindowX', 'presenterWindowY', 'presenterWindowW', 'presenterWindowH'].forEach((key) => {
        assert.deepStrictEqual(validateSettingsPatch({ [key]: 120 }), { value: { [key]: 120 }, errors: [] }, key + ' takes a number');
        assert.deepStrictEqual(validateSettingsPatch({ [key]: -1280 }), { value: { [key]: -1280 }, errors: [] }, key + ' takes a negative number');
        assert.deepStrictEqual(validateSettingsPatch({ [key]: null }), { value: { [key]: null }, errors: [] }, key + ' takes null');
        assert.strictEqual(validateSettingsPatch({ [key]: 'left' }).errors.length, 1, key + ' refuses text');
        assert.strictEqual(validateSettingsPatch({ [key]: 5000000 }).errors.length, 1, key + ' refuses a huge number');
    });
});

test('the defaults of server.js pass their own rules', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8').replace(/\r\n/g, '\n');
    const block = src.match(/^let settings = (\{\n[\s\S]*?^\});/m);
    const defaults = new Function('return ' + block[1] + ';')();
    const r = validateSettingsPatch(defaults);
    assert.deepStrictEqual(r.errors, []);
    assert.deepStrictEqual(r.value, defaults);
});

test('lib is packaged', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.ok(pkg.build.files.includes('lib/**/*'), 'build.files must ship lib/ with the app');
    assert.ok(pkg.scripts.test.includes('tests/settings.test.js'), 'npm test must run this file');
});

test('syncPixeraHost accepts text and rejects numbers and long text', () => {
    let r = validateSettingsPatch({ syncPixeraHost: '192.168.1.20' });
    assert.deepStrictEqual(r.errors, []);
    assert.strictEqual(r.value.syncPixeraHost, '192.168.1.20');
    assert.deepStrictEqual(validateSettingsPatch({ syncPixeraHost: '' }).errors, []);
    assert.strictEqual(validateSettingsPatch({ syncPixeraHost: 5 }).errors.length, 1);
    assert.strictEqual(validateSettingsPatch({ syncPixeraHost: null }).errors.length, 1);
    assert.strictEqual(validateSettingsPatch({ syncPixeraHost: 'x'.repeat(2049) }).errors.length, 1);
    assert.deepStrictEqual(validateSettingsPatch({ syncPixeraHost: 'x'.repeat(2048) }).errors, []);
});

test('migrateSavedSettings gives Pixera the host a v3.0.1 file kept in syncHost', () => {
    // only when Pixera was the source: with another source syncHost held that source's address
    assert.strictEqual(migrateSavedSettings({ syncProvider: 'pixera', syncHost: '10.0.0.5' }).syncPixeraHost, '10.0.0.5');
    assert.strictEqual(migrateSavedSettings({ syncProvider: 'resolume', syncHost: '10.0.0.5' }).syncPixeraHost, undefined);
    assert.strictEqual(migrateSavedSettings({ syncProvider: 'http', syncHost: 'http://10.0.0.7/api/status' }).syncPixeraHost, undefined);
    assert.strictEqual(migrateSavedSettings({ syncHost: '10.0.0.5' }).syncPixeraHost, undefined);
    // already saved: not touched
    const kept = migrateSavedSettings({ syncProvider: 'pixera', syncHost: '10.0.0.5', syncPixeraHost: '10.0.0.9' });
    assert.strictEqual(kept.syncPixeraHost, '10.0.0.9');
    assert.strictEqual(kept.syncHost, '10.0.0.5');
    // an empty Pixera host that was saved on purpose stays empty
    assert.strictEqual(migrateSavedSettings({ syncProvider: 'pixera', syncHost: '10.0.0.5', syncPixeraHost: '' }).syncPixeraHost, '');
    // a syncHost that is not text is not a host
    assert.strictEqual(migrateSavedSettings({ syncProvider: 'pixera', syncHost: null }).syncPixeraHost, undefined);
    // the input is not changed and nothing else is
    const input = { syncProvider: 'pixera', syncHost: '10.0.0.5', timerX: 3 };
    const out = migrateSavedSettings(input);
    assert.deepStrictEqual(input, { syncProvider: 'pixera', syncHost: '10.0.0.5', timerX: 3 });
    assert.notStrictEqual(out, input);
    assert.deepStrictEqual(out, { syncProvider: 'pixera', syncHost: '10.0.0.5', timerX: 3, syncPixeraHost: '10.0.0.5' });
});
