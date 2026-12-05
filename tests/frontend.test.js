const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const publicDir = path.join(__dirname, '..', 'public');

test('frontend scripts parse (index.html)', () => {
    const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
    const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
    assert.ok(scripts.length > 0, 'expected at least one script block');
    for (const s of scripts) {
        const code = s.replace(/<\/?script>/g, '');
        assert.doesNotThrow(() => new Function(code), 'index.html script must parse');
    }
});

test('frontend scripts parse (presenter.html)', () => {
    const html = fs.readFileSync(path.join(publicDir, 'presenter.html'), 'utf8');
    const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
    assert.ok(scripts.length > 0, 'expected at least one script block');
    for (const s of scripts) {
        const code = s.replace(/<\/?script>/g, '');
        assert.doesNotThrow(() => new Function(code), 'presenter.html script must parse');
    }
});

test('main.js and companion module parse', () => {
    const root = path.join(__dirname, '..');
    const moduleDir = path.join(root, 'companion', 'smart-timer-pro');
    const libFiles = fs.readdirSync(path.join(moduleDir, 'lib')).map((f) => 'companion/smart-timer-pro/lib/' + f);
    for (const f of ['main.js', 'server.js', 'preload.js', 'companion/smart-timer-pro/icons.js', ...libFiles]) {
        assert.doesNotThrow(() => new Function(fs.readFileSync(path.join(root, f), 'utf8')), f + ' must parse');
    }
    // the module entry is an ES module: let node check its syntax
    const check = require('node:child_process').spawnSync(process.execPath, ['--check', path.join(moduleDir, 'main.mjs')], { encoding: 'utf8' });
    assert.strictEqual(check.status, 0, 'companion/smart-timer-pro/main.mjs must parse: ' + check.stderr);
});

function presenterHtml() {
    return fs.readFileSync(path.join(publicDir, 'presenter.html'), 'utf8').replace(/\r\n/g, '\n');
}

test('presenter.html draws both timers from timer-view.js and has no separate second-timer stage', () => {
    const html = presenterHtml();
    assert.ok(html.includes('/js/timer-view.js'), 'loads timer-view.js');
    assert.ok(html.includes('timerView('), 'calls timerView(');
    assert.ok(!html.includes('buildTimer2Stage'), 'no separate second-timer stage');
    assert.ok(!html.includes('s.logoData'), 'does not read logoData from the state');
    assert.ok(!html.includes('SECOND TIMER'), 'no hard-coded second timer caption');
});

test('presenter.html only reassigns the logo when its URL changes', () => {
    const html = presenterHtml();
    assert.match(html, /if\s*\(\s*img\.getAttribute\('src'\)\s*!==\s*url\s*\)\s*img\.src\s*=\s*url/);
});
