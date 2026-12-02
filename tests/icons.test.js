// tests/icons.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const { ICON_SOURCES, sourceForSize, ICO_SIZES, ICNS_SIZES } = require('../scripts/icon-sources.js');

test('icon size rule: master from 48px, simplified 32-47px, ring only below 32px', () => {
    assert.strictEqual(sourceForSize(1024), 'master');
    assert.strictEqual(sourceForSize(48), 'master');
    assert.strictEqual(sourceForSize(47), 's32');
    assert.strictEqual(sourceForSize(32), 's32');
    assert.strictEqual(sourceForSize(31), 's16');
    assert.strictEqual(sourceForSize(24), 's16');
    assert.strictEqual(sourceForSize(16), 's16');
});

test('icon size lists', () => {
    assert.deepStrictEqual(ICO_SIZES, [256, 128, 96, 64, 48, 32, 24, 16]);
    assert.deepStrictEqual(ICNS_SIZES, [16, 32, 64, 128, 256, 512, 1024]);
});

test('icon sources exist and are self-contained 512 SVGs', () => {
    assert.deepStrictEqual(Object.keys(ICON_SOURCES).sort(), ['dark', 'master', 's16', 's32', 'white']);
    for (const rel of Object.values(ICON_SOURCES)) {
        const svg = fs.readFileSync(path.join(root, rel), 'utf8');
        assert.ok(svg.startsWith('<svg'), rel + ' must start with <svg');
        assert.ok(svg.includes('viewBox="0 0 512 512"'), rel + ' viewBox');
        assert.ok(!/<style|<script|href=|url\(http/i.test(svg), rel + ' must be self-contained');
    }
});

test('single-colour sources use one hue only', () => {
    const white = fs.readFileSync(path.join(root, ICON_SOURCES.white), 'utf8');
    const dark = fs.readFileSync(path.join(root, ICON_SOURCES.dark), 'utf8');
    assert.ok(!/#22C55E|#EF4444|#F59E0B/i.test(white + dark), 'no status colours in single-colour icons');
    assert.ok(!white.includes('<rect width="512"'), 'white icon has no tile');
});
