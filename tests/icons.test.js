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
function pngInfo(file) {
    const b = fs.readFileSync(path.join(root, file));
    assert.strictEqual(b.toString('latin1', 1, 4), 'PNG', file + ' is a PNG');
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colorType: b.readUInt8(25) };
}

test('generated PNGs have the expected sizes and an alpha channel', () => {
    const expected = {
        'assets/icon.png': 256, 'public/images/logo.png': 256,
        'assets/tray.png': 16, 'assets/tray@1.5x.png': 24, 'assets/tray@2x.png': 32,
        'public/favicon-32.png': 32, 'public/favicon-16.png': 16,
    };
    for (const [file, size] of Object.entries(expected)) {
        const info = pngInfo(file);
        assert.strictEqual(info.width, size, file + ' width');
        assert.strictEqual(info.height, size, file + ' height');
        assert.strictEqual(info.colorType, 6, file + ' must be RGBA');
    }
});

test('icon.ico holds the 8 sizes in order', () => {
    const b = fs.readFileSync(path.join(root, 'assets/icon.ico'));
    assert.strictEqual(b.readUInt16LE(4), ICO_SIZES.length);
    const sizes = ICO_SIZES.map((_, i) => b.readUInt8(6 + 16 * i) || 256);
    assert.deepStrictEqual(sizes, ICO_SIZES);
});

test('icon.icns is well formed', () => {
    const b = fs.readFileSync(path.join(root, 'assets/icon.icns'));
    assert.strictEqual(b.toString('ascii', 0, 4), 'icns');
    assert.strictEqual(b.readUInt32BE(4), b.length);
});
test('tray uses the small-size artwork', () => {
    const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8').replace(/\r\n/g, '\n');
    const tray = main.slice(main.indexOf('function createTray'), main.indexOf('function createTray') + 400);
    assert.ok(tray.includes("'tray.png'"), 'createTray must load assets/tray.png');
});

test('in-app header logo is the full-colour icon', () => {
    const logo = fs.readFileSync(path.join(root, 'public/images/logo.png'));
    const icon = fs.readFileSync(path.join(root, 'assets/icon.png'));
    assert.ok(logo.equals(icon), 'public/images/logo.png must be the colour icon, not the single-colour version');
});
