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
