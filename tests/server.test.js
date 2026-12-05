const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 32123;
const BASE = `http://127.0.0.1:${PORT}`;
let serverProc = null;
let dataDir = null;

function api(path, opts = {}) {
    return fetch(BASE + path, opts);
}

function json(path, opts = {}) {
    return api(path, opts).then(async (r) => {
        const body = await r.text();
        return { status: r.status, body: body ? JSON.parse(body) : null };
    });
}

before(async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-test-'));
    serverProc = spawn(process.execPath, ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, PORT: String(PORT), STP_DATA_DIR: dataDir, HOST: '127.0.0.1' },
        stdio: 'ignore',
    });

    // Wait for the server to come up
    for (let i = 0; i < 40; i++) {
        try {
            await api('/api/state', { signal: AbortSignal.timeout(500) });
            return;
        } catch (e) {
            await new Promise((r) => setTimeout(r, 250));
        }
    }
    throw new Error('Server did not start');
});

after(() => {
    if (serverProc) serverProc.kill();
    if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

test('state endpoint responds', async () => {
    const r = await json('/api/state');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.mode, 'countdown');
});

test('countdown runs and stops at zero (drift engine)', async () => {
    await api('/api/reset?sec=2');
    await api('/api/start');
    await new Promise((r) => setTimeout(r, 2600));
    const r = await json('/api/state');
    assert.strictEqual(r.body.timeLeft, 0);
    assert.strictEqual(r.body.isRunning, false);
});

test('add/subtract and reset', async () => {
    await api('/api/reset?sec=60');
    await api('/api/add?sec=30');
    let r = await json('/api/state');
    assert.strictEqual(r.body.timeLeft, 90);
    await api('/api/add?sec=-10');
    r = await json('/api/state');
    assert.strictEqual(r.body.timeLeft, 80);
});

test('quick messages CRUD', async () => {
    await api('/api/messages/remove?index=0');
    let r = await json('/api/messages');
    const before = r.body.length;
    await api('/api/messages/add?text=' + encodeURIComponent('Hello Test'));
    r = await json('/api/messages');
    assert.strictEqual(r.body.length, before + 1);
    const idx = r.body.indexOf('Hello Test');
    await api('/api/messages/edit?index=' + idx + '&text=' + encodeURIComponent('Edited'));
    r = await json('/api/messages');
    assert.strictEqual(r.body[idx], 'Edited');
});

test('agenda flow with auto-advance', async () => {
    await api('/api/agenda/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Opening', seconds: 2 }),
    });
    await api('/api/agenda/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Keynote', seconds: 3 }),
    });
    let r = await json('/api/agenda');
    assert.strictEqual(r.body.items.length, 2);

    await api('/api/agenda/start');
    await new Promise((r) => setTimeout(r, 2500));
    r = await json('/api/state');
    assert.strictEqual(r.body.agendaActive, true);
    assert.strictEqual(r.body.agendaName, 'Keynote');

    await api('/api/agenda/stop');
    r = await json('/api/state');
    assert.strictEqual(r.body.agendaActive, false);
});

test('audio upload (danger slot)', async () => {
    await api('/api/audio/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'danger', audio: 'data:audio/wav;base64,AA==' }),
    });
    const r = await json('/api/audio');
    assert.ok(r.body.audioDanger);
});

test('profile export/import roundtrip', async () => {
    await api('/api/messages/add?text=' + encodeURIComponent('ProfileMsg'));
    const r = await json('/api/profile/export');
    assert.ok(r.body.settings);
    assert.ok(Array.isArray(r.body.quickMessages));
    await api('/api/messages/remove?index=0');
    const before = await json('/api/messages');
    await api('/api/profile/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(r.body),
    });
    const after = await json('/api/messages');
    assert.ok(after.body.length >= before.body.length);
});

test('external sync transport endpoints', async () => {
    let r = await json('/api/sync/state');
    assert.strictEqual(r.status, 200);
    assert.ok(r.body.syncTimer);

    await api('/api/sync/start');
    r = await json('/api/sync/state');
    assert.strictEqual(r.body.syncTimer.isRunning, true);

    await api('/api/sync/pause');
    r = await json('/api/sync/state');
    assert.strictEqual(r.body.syncTimer.isRunning, false);

    await api('/api/sync/follow?mode=on');
    r = await json('/api/sync/state');
    assert.strictEqual(r.body.syncTimer.following, true);

    await api('/api/sync/follow?mode=toggle');
    r = await json('/api/sync/state');
    assert.strictEqual(r.body.syncTimer.following, false);

    await api('/api/sync/now');
    assert.strictEqual(r.status || 200, 200);

    await api('/api/sync/reset');
    r = await json('/api/sync/state');
    assert.strictEqual(r.body.syncTimer.isRunning, false);
    assert.strictEqual(r.body.syncTimer.following, false);
});

test('companion exposes external sync fields', async () => {
    const r = await json('/api/companion');
    assert.ok('syncTime' in r.body);
    assert.ok('syncTimeMs' in r.body);
    assert.ok('syncConnected' in r.body);
    assert.ok('syncRunning' in r.body);
    assert.ok('syncFollowing' in r.body);
    assert.ok('syncSource' in r.body);
    assert.strictEqual(typeof r.body.syncTimeMs, 'number');
});

test('external sync settings roundtrip', async () => {
    let r = await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncProvider: 'resolume', syncHost: '10.0.0.5', syncPort: '8080', syncTarget: 'column' }),
    });
    assert.strictEqual(r.status, 200);
    const s = await json('/api/settings');
    assert.strictEqual(s.body.syncProvider, 'resolume');
    assert.strictEqual(s.body.syncHost, '10.0.0.5');
    // a number sent as text is stored as a number
    assert.strictEqual(s.body.syncPort, 8080);
    assert.strictEqual(s.body.syncTarget, 'column');
});

test('pixera provider polls TCP JSON-RPC (delimiter framing)', async () => {
    const net = require('node:net');
    const mock = net.createServer((sock) => {
        let buf = Buffer.alloc(0);
        sock.on('data', (d) => {
            buf = Buffer.concat([buf, d]);
            const text = buf.toString('utf8');
            if (text.includes('0xPX')) {
                for (const chunk of text.split('0xPX')) {
                    const t = chunk.trim();
                    if (!t) continue;
                    let req;
                    try { req = JSON.parse(t); } catch (e) { continue; }
                    let result = 900;
                    if (req.method === 'Pixera.Compound.getCurrentCountdownOfTimeline') result = 900;
                    else if (req.method === 'Pixera.Compound.getFpsOfTimeline') result = 30;
                    sock.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, result }) + '0xPX');
                }
            }
        });
    });
    await new Promise((r) => mock.listen(0, '127.0.0.1', r));
    const port = mock.address().port;

    await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncProvider: 'pixera', syncPixeraHost: '127.0.0.1', syncPixeraPort: port, syncPixeraTimeline: 'Timeline 1', syncPixeraFraming: 'delimiter' }),
    });

    await new Promise((r) => setTimeout(r, 1800));
    const st = await json('/api/sync/state');
    assert.strictEqual(st.body.syncTimer.connected, true);
    assert.ok(Math.abs(st.body.syncTimer.timeLeft - 30) < 0.6, 'remaining = 900 frames / 30 fps = 30s, got ' + st.body.syncTimer.timeLeft);
    assert.ok(String(st.body.syncTimer.sourceLabel).startsWith('PIXERA'));

    await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncProvider: 'none' }),
    });
    mock.close();
});

test('sync connection test endpoint (pixera diagnostics)', async () => {
    const net = require('node:net');
    const mock = net.createServer((sock) => {
        let buf = Buffer.alloc(0);
        sock.on('data', (d) => {
            buf = Buffer.concat([buf, d]);
            const text = buf.toString('utf8');
            if (text.includes('0xPX')) {
                for (const chunk of text.split('0xPX')) {
                    const t = chunk.trim();
                    if (!t) continue;
                    let req;
                    try { req = JSON.parse(t); } catch (e) { continue; }
                    sock.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, result: 461 }) + '0xPX');
                }
            }
        });
    });
    await new Promise((r) => mock.listen(0, '127.0.0.1', r));
    const port = mock.address().port;

    await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncProvider: 'pixera', syncPixeraHost: '127.0.0.1', syncPixeraPort: port, syncPixeraTimeline: 'Timeline 1', syncPixeraFraming: 'delimiter' }),
    });
    let r = await json('/api/sync/test');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.ok, true);
    assert.ok(String(r.body.detail).includes('461'));

    await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncProvider: 'none' }),
    });
    r = await json('/api/sync/test');
    assert.strictEqual(r.body.ok, false);
    mock.close();
});

test('second timer runs independently (countdown + count-up)', async () => {
    await api('/api/timer2/reset?sec=90');
    let r = await json('/api/state');
    assert.strictEqual(r.body.timer2.timeLeft, 90);
    assert.strictEqual(r.body.timer2.mode, 'countdown');

    await api('/api/timer2/start');
    await new Promise((res) => setTimeout(res, 1300));
    r = await json('/api/state');
    assert.strictEqual(r.body.timer2.isRunning, true);
    assert.ok(r.body.timer2.timeLeft < 90);

    await api('/api/timer2/pause');
    r = await json('/api/state');
    assert.strictEqual(r.body.timer2.isRunning, false);

    // main timer is untouched
    assert.ok('timeLeft' in r.body);

    await api('/api/timer2/mode?set=countup');
    await api('/api/timer2/start');
    await new Promise((res) => setTimeout(res, 1300));
    r = await json('/api/state');
    assert.strictEqual(r.body.timer2.mode, 'countup');
    assert.ok(r.body.timer2.countupTime >= 1);
    await api('/api/timer2/pause');

    await api('/api/timer2/add?sec=60');
    r = await json('/api/state');
    assert.ok(r.body.timer2.countupTime >= 61);

    await api('/api/timer2/mode?set=timeofday');
    r = await json('/api/state');
    assert.strictEqual(r.body.timer2.mode, 'timeofday');
    assert.strictEqual(r.body.timer2.isRunning, false);
});

test('CSRF: foreign origin blocked', async () => {
    let r = await api('/api/reset?sec=5', { headers: { Origin: 'http://evil.com' } });
    assert.strictEqual(r.status, 403);
    r = await api('/api/reset?sec=5', { headers: { Origin: BASE } });
    assert.strictEqual(r.status, 200);
    r = await api('/api/state');
    assert.strictEqual(r.status, 200);
});

test('undo restores previous state', async () => {
    await api('/api/reset?sec=300');
    await api('/api/start');
    await api('/api/reset?sec=99');
    let r = await json('/api/state');
    assert.strictEqual(r.body.timeLeft, 99);
    r = await api('/api/undo');
    assert.strictEqual(r.status, 200);
    r = await json('/api/state');
    assert.strictEqual(r.body.timeLeft, 300);
});

test('session log records events and exports CSV', async () => {
    await api('/api/log/clear');
    await api('/api/reset?sec=10');
    await api('/api/start');
    const r = await json('/api/log');
    assert.ok(Array.isArray(r.body));
    assert.ok(r.body.some((e) => e.type === 'reset'));
    assert.ok(r.body.some((e) => e.type === 'start'));
    const csv = await api('/api/log/export');
    assert.strictEqual(csv.status, 200);
    const text = await csv.text();
    assert.ok(text.startsWith('time,type,label'));
});

test('prestart mode is removed', async () => {
    let r = await api('/api/mode?set=prestart');
    assert.strictEqual(r.status, 400);
    r = await json('/api/state');
    assert.notStrictEqual(r.body.mode, 'prestart');
});

test('agenda stop returns to countdown and timer works again', async () => {
    await api('/api/agenda/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'T1', seconds: 5 }),
    });
    await api('/api/agenda/start');
    let r = await json('/api/state');
    assert.strictEqual(r.body.mode, 'agenda');
    await api('/api/agenda/stop');
    r = await json('/api/state');
    assert.strictEqual(r.body.mode, 'countdown');
    assert.strictEqual(r.body.agendaActive, false);

    // transport works again after stop
    await api('/api/reset?sec=2');
    await api('/api/start');
    await new Promise((res) => setTimeout(res, 2500));
    r = await json('/api/state');
    assert.strictEqual(r.body.timeLeft, 0);
    assert.strictEqual(r.body.isRunning, false);
});

test('PIN protection', async () => {
    // Set PIN
    let r = await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiPin: '1234' }),
    });
    assert.strictEqual(r.status, 200);

    // Control without PIN -> 401
    r = await api('/api/reset?sec=10');
    assert.strictEqual(r.status, 401);

    // Control with PIN -> 200
    r = await api('/api/reset?sec=10&pin=1234');
    assert.strictEqual(r.status, 200);

    // Read-only stays open
    r = await api('/api/state');
    assert.strictEqual(r.status, 200);
    r = await api('/api/companion');
    assert.strictEqual(r.status, 200);

    // PIN never leaks in settings
    const s = await json('/api/settings');
    assert.strictEqual(s.body.apiPin, undefined);
    assert.strictEqual(s.body.apiPinEnabled, true);

    // Clear PIN (requires PIN)
    r = await api('/api/settings?pin=1234', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiPin: '' }),
    });
    assert.strictEqual(r.status, 200);
    r = await api('/api/reset?sec=5');
    assert.strictEqual(r.status, 200);
});

function postSettings(body, query = '') {
    return json('/api/settings' + query, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
}

function settingsOnDisk() {
    const file = path.join(dataDir, 'settings.json');
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

test('POST /api/settings with an unknown key returns 400 and saves nothing', async () => {
    const before = await json('/api/settings');
    assert.notStrictEqual(before.body.timerX, 33);

    const r = await postSettings({ timerX: 33, showClock: !before.body.showClock, prestartLabel: 'STARTS IN' });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error, 'invalid_settings');
    assert.deepStrictEqual(r.body.details, ['unknown setting: prestartLabel']);

    const s = await json('/api/settings');
    assert.ok(!('prestartLabel' in s.body), 'the unknown key must not be stored');
    assert.strictEqual(s.body.timerX, before.body.timerX, 'the valid keys of a refused request must not be stored');
    assert.strictEqual(s.body.showClock, before.body.showClock);
    assert.ok(!('prestartLabel' in settingsOnDisk()));

    // an invalid value refuses the request the same way
    const bad = await postSettings({ timerY: 40, timerX: 500, showHours: 'yes' });
    assert.strictEqual(bad.status, 400);
    assert.strictEqual(bad.body.error, 'invalid_settings');
    assert.strictEqual(bad.body.details.length, 2);
    assert.ok(bad.body.details[0].startsWith('invalid value for timerX: '));
    assert.ok(bad.body.details[1].startsWith('invalid value for showHours: '));
    const after = await json('/api/settings');
    assert.strictEqual(after.body.timerY, before.body.timerY);
    assert.strictEqual(after.body.showHours, before.body.showHours);
});

test('POST /api/settings saves zero', async () => {
    const before = await json('/api/settings');
    const r = await postSettings({ timerX: 0, clockY: '0' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.timerX, 0, 'the answer is still the public settings');
    assert.strictEqual(r.body.apiPin, undefined);

    const s = await json('/api/settings');
    assert.strictEqual(s.body.timerX, 0);
    assert.strictEqual(s.body.clockY, 0);
    assert.strictEqual(settingsOnDisk().timerX, 0);

    await postSettings({ timerX: before.body.timerX, clockY: before.body.clockY });
});

test('POST /api/settings with an empty apiPin removes the PIN', async () => {
    let r = await postSettings({ apiPin: '4321' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.apiPinEnabled, true);

    // without the current PIN nothing changes
    r = await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiPin: '' }),
    });
    assert.strictEqual(r.status, 401);
    assert.strictEqual((await json('/api/settings')).body.apiPinEnabled, true);

    r = await postSettings({ apiPin: '' }, '?pin=4321');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.apiPinEnabled, false);
    assert.strictEqual((await json('/api/settings')).body.apiPinEnabled, false);
    assert.strictEqual((await api('/api/reset?sec=5')).status, 200);
});

test('the PIN also guards a path written in another case or with a trailing slash', async () => {
    let r = await postSettings({ apiPin: '4321' });
    assert.strictEqual(r.status, 200);

    // Express matches routes without regard to case or a trailing slash; the PIN check has to as well
    const variants = ['/api/Settings', '/api/settings/', '/API/settings', '/api/SETTINGS/'];
    for (const v of variants) {
        const res = await api(v, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiPin: '' }),
        });
        assert.strictEqual(res.status, 401, v + ' must ask for the PIN');
    }
    for (const v of ['/api/Reset?sec=5', '/api/reset/?sec=5', '/api/Profile/Import', '/api/profile/import/']) {
        const res = await api(v, { method: v.includes('mport') ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: v.includes('mport') ? '{}' : undefined });
        assert.strictEqual(res.status, 401, v + ' must ask for the PIN');
    }
    assert.strictEqual((await json('/api/settings')).body.apiPinEnabled, true, 'the PIN is still set');

    r = await postSettings({ apiPin: '' }, '?pin=4321');
    assert.strictEqual(r.status, 200);
});

test('profile import ignores unknown settings keys', async () => {
    const exported = await json('/api/profile/export');
    const original = exported.body.settings;
    const profile = JSON.parse(JSON.stringify(exported.body));
    profile.settings.prestartLabel = 'STARTS IN';
    profile.settings.timerX = 500;
    profile.settings.timerY = original.timerY === 40 ? 41 : 40;
    profile.settings.agenda = [{ name: 'Imported', seconds: 90 }];

    const r = await api('/api/profile/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
    });
    assert.strictEqual(r.status, 200);

    const s = await json('/api/settings');
    assert.ok(!('prestartLabel' in s.body), 'an old key must not be stored');
    assert.strictEqual(s.body.timerX, original.timerX, 'an invalid value is left as it was');
    assert.strictEqual(s.body.timerY, profile.settings.timerY, 'the valid keys are imported');
    assert.deepStrictEqual(s.body.agenda, [{ name: 'Imported', seconds: 90 }], 'the agenda travels in the profile');
    const disk = settingsOnDisk();
    assert.ok(!('prestartLabel' in disk));
    assert.ok(!('apiPinEnabled' in disk), 'apiPinEnabled is part of the export only');

    // put the settings back
    await api('/api/profile/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(exported.body),
    });
    assert.strictEqual((await json('/api/settings')).body.timerY, original.timerY);
});

test('a settings file written by v3.0.1 still loads at startup', async () => {
    // what an old installation can have on disk: a key that no longer exists, a key left by an
    // old profile import, numbers stored as text and a value outside today's limits
    const saved = {
        colorNormal: '#22d3ee',
        timerSize: 30,
        syncPort: '8080',
        flashTimes: '6',
        warningThreshold: 3,
        prestartLabel: 'STARTS IN',
        apiPinEnabled: false,
        agenda: [{ name: 'Opening', seconds: 300 }],
        hotkeys: { toggle: 'Space', reset: 'KeyR', message: 'KeyM' },
    };
    const oldDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-test-old-'));
    fs.writeFileSync(path.join(oldDir, 'settings.json'), JSON.stringify(saved));
    const port = PORT + 2;
    const base = `http://127.0.0.1:${port}`;
    const proc = spawn(process.execPath, ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, PORT: String(port), STP_DATA_DIR: oldDir, HOST: '127.0.0.1' },
        stdio: 'ignore',
    });
    try {
        let up = false;
        for (let i = 0; i < 40 && !up; i++) {
            try {
                await fetch(base + '/api/state', { signal: AbortSignal.timeout(500) });
                up = true;
            } catch (e) {
                await new Promise((r) => setTimeout(r, 250));
            }
        }
        assert.ok(up, 'the server must start with the old file');

        // loading does not validate: everything in the file is still there
        let s = await (await fetch(base + '/api/settings')).json();
        assert.strictEqual(s.colorNormal, '#22d3ee');
        assert.strictEqual(s.timerSize, 30);
        assert.strictEqual(s.syncPort, '8080');
        assert.strictEqual(s.warningThreshold, 3);
        assert.strictEqual(s.prestartLabel, 'STARTS IN');
        assert.deepStrictEqual(s.agenda, saved.agenda);
        assert.strictEqual(s.timerX, 50, 'keys missing from the file keep their default');

        // and a valid change is accepted on top of it, without dropping what was loaded
        const r = await fetch(base + '/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ timerX: 20 }),
        });
        assert.strictEqual(r.status, 200);
        const disk = JSON.parse(fs.readFileSync(path.join(oldDir, 'settings.json'), 'utf8'));
        assert.strictEqual(disk.timerX, 20);
        assert.strictEqual(disk.colorNormal, '#22d3ee');
        assert.deepStrictEqual(disk.agenda, saved.agenda);
    } finally {
        proc.kill();
        fs.rmSync(oldDir, { recursive: true, force: true });
    }
});

// --- Phase 4: Pixera host, OSC rebinding, connection test with candidate values ---

function postTest(body, query = '') {
    return json('/api/sync/test' + query, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
}

function sendOsc(port, address, value) {
    const dgram = require('node:dgram');
    const pad = (b) => Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]);
    const val = Buffer.alloc(4);
    val.writeFloatBE(value, 0);
    const msg = Buffer.concat([pad(Buffer.from(address)), pad(Buffer.from(',f')), val]);
    return new Promise((resolve) => {
        const sock = dgram.createSocket('udp4');
        sock.send(msg, port, '127.0.0.1', () => { sock.close(); resolve(); });
    });
}

// polls /api/state until the sync timer shows `value`, up to ~1.5 s
async function syncTimeLeftBecomes(value) {
    for (let i = 0; i < 30; i++) {
        const st = await json('/api/state');
        if (Math.abs(st.body.syncTimer.timeLeft - value) < 0.01) return true;
        await new Promise((r) => setTimeout(r, 50));
    }
    return false;
}

test('Pixera uses its own host; the Resolume host is not shared with it', async () => {
    const net = require('node:net');
    const mock = net.createServer((sock) => {
        sock.on('data', (d) => {
            for (const chunk of d.toString('utf8').split('0xPX')) {
                const t = chunk.trim();
                if (!t) continue;
                let req;
                try { req = JSON.parse(t); } catch (e) { continue; }
                sock.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, result: 461 }) + '0xPX');
            }
        });
    });
    await new Promise((r) => mock.listen(0, '127.0.0.1', r));
    const port = mock.address().port;
    try {
        // only syncHost set: Pixera has no IP
        await postSettings({ syncProvider: 'pixera', syncHost: '127.0.0.1', syncPixeraHost: '', syncPixeraPort: port });
        let r = await json('/api/sync/test');
        assert.strictEqual(r.body.ok, false);
        assert.ok(/no IP/i.test(r.body.detail), r.body.detail);

        await postSettings({ syncPixeraHost: '127.0.0.1' });
        r = await json('/api/sync/test');
        assert.strictEqual(r.body.ok, true, r.body.detail);
        assert.strictEqual((await json('/api/sync/state')).body.pixeraHost, '127.0.0.1');
    } finally {
        await postSettings({ syncProvider: 'none', syncHost: '', syncPixeraHost: '' });
        mock.close();
    }
});

test('POST /api/sync/test uses candidate values and saves nothing', async () => {
    const http = require('node:http');
    const srv = http.createServer((req, res) => { res.end('{"position":0.5}'); });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${srv.address().port}/pos`;
    try {
        await postSettings({ syncProvider: 'none', syncHttpUrl: '' });
        const before = (await json('/api/settings')).body;

        let r = await postTest({ syncProvider: 'http', syncHttpUrl: url });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.body.ok, true, r.body.detail);
        assert.ok(String(r.body.detail).includes(url));
        let s = (await json('/api/settings')).body;
        assert.strictEqual(s.syncProvider, before.syncProvider, 'the candidate provider is not saved');
        assert.strictEqual(s.syncHttpUrl, before.syncHttpUrl, 'the candidate URL is not saved');
        assert.ok(!('syncProvider' in settingsOnDisk()) || settingsOnDisk().syncProvider === before.syncProvider);

        // the applied settings are what GET tests
        r = await json('/api/sync/test');
        assert.strictEqual(r.body.ok, false);

        r = await postTest({ syncProvider: 'pixera', syncPixeraHost: '' });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.body.ok, false);
        assert.ok(/no IP/i.test(r.body.detail), r.body.detail);

        // no body: tests the applied settings
        r = await json('/api/sync/test', { method: 'POST' });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.body.ok, false);
    } finally {
        srv.close();
    }
});

test('POST /api/sync/test refuses keys that are not sync settings or not valid', async () => {
    let r = await postTest({ timerX: 5 });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error, 'invalid_settings');
    assert.ok(Array.isArray(r.body.details) && r.body.details.length >= 1);

    r = await postTest({ syncPort: 99999 });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error, 'invalid_settings');

    r = await postTest({ syncProvider: 'nope' });
    assert.strictEqual(r.status, 400);

    r = await postTest({ apiPin: '' });
    assert.strictEqual(r.status, 400, 'apiPin does not start with sync');
    r = await postTest(['syncHost']);
    assert.strictEqual(r.status, 400);
});

test('/api/sync/test asks for the PIN (GET and POST, any case)', async () => {
    await postSettings({ apiPin: '2468' });
    try {
        for (const v of ['/api/sync/test', '/api/Sync/Test/', '/API/sync/test/']) {
            for (const method of ['GET', 'POST']) {
                const res = await api(v, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: method === 'POST' ? '{}' : undefined,
                });
                assert.strictEqual(res.status, 401, method + ' ' + v + ' must ask for the PIN');
            }
        }
        let r = await postTest({ syncProvider: 'none' }, '?pin=2468');
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.body.ok, false);
        assert.strictEqual((await api('/api/sync/test?pin=2468')).status, 200);
    } finally {
        await postSettings({ apiPin: '' }, '?pin=2468');
    }
    assert.strictEqual((await json('/api/settings')).body.apiPinEnabled, false);
});

test('OSC receiver follows the port when it is changed', async () => {
    const PORT_A = 39101;
    const PORT_B = 39102;
    try {
        await api('/api/sync/reset');
        let r = await postSettings({
            syncProvider: 'osc', syncOscPort: PORT_A, syncOscAddress: '/sync/position', syncOscMode: 'seconds',
        });
        assert.strictEqual(r.status, 200);
        await new Promise((res) => setTimeout(res, 700)); // the 500 ms cycle binds the socket

        await sendOsc(PORT_A, '/sync/position', 41.5);
        assert.ok(await syncTimeLeftBecomes(41.5), 'a message to port A is received');

        r = await postSettings({ syncOscPort: PORT_B });
        assert.strictEqual(r.status, 200);
        await new Promise((res) => setTimeout(res, 700));

        await sendOsc(PORT_B, '/sync/position', 17.25);
        assert.ok(await syncTimeLeftBecomes(17.25), 'a message to port B is received');

        await sendOsc(PORT_A, '/sync/position', 99);
        await new Promise((res) => setTimeout(res, 300));
        const st = await json('/api/state');
        assert.ok(Math.abs(st.body.syncTimer.timeLeft - 17.25) < 0.01, 'port A is no longer listened to, got ' + st.body.syncTimer.timeLeft);

        // OSC test with candidate port: the active one is reported active, a free one is free,
        // a busy one is busy, and the active receiver does not change
        r = await postTest({ syncProvider: 'osc', syncOscPort: PORT_B });
        assert.strictEqual(r.body.ok, true, r.body.detail);
        assert.ok(/active/i.test(r.body.detail), r.body.detail);
        r = await postTest({ syncProvider: 'osc', syncOscPort: PORT_A });
        assert.strictEqual(r.body.ok, true, r.body.detail);
        assert.ok(/free/i.test(r.body.detail), r.body.detail);
        await sendOsc(PORT_B, '/sync/position', 8);
        assert.ok(await syncTimeLeftBecomes(8), 'the receiver is still on port B after the test');
        await sendOsc(PORT_A, '/sync/position', 77);
        await new Promise((res) => setTimeout(res, 300));
        assert.ok(Math.abs((await json('/api/state')).body.syncTimer.timeLeft - 8) < 0.01, 'the test did not move the receiver to A');

        // a busy port does not take the server down
        const dgram = require('node:dgram');
        const blocker = dgram.createSocket('udp4');
        await new Promise((res) => blocker.bind(PORT_A, res));
        try {
            r = await postTest({ syncProvider: 'osc', syncOscPort: PORT_A });
            assert.strictEqual(r.body.ok, false);
            assert.ok(/in use|busy/i.test(r.body.detail), r.body.detail);
            await postSettings({ syncOscPort: PORT_A });
            await new Promise((res) => setTimeout(res, 1200));
            assert.strictEqual((await api('/api/state')).status, 200, 'the server keeps running when the port is taken');
        } finally {
            blocker.close();
        }
        // once the port is free again the receiver takes it
        await new Promise((res) => setTimeout(res, 1200));
        await sendOsc(PORT_A, '/sync/position', 5);
        assert.ok(await syncTimeLeftBecomes(5), 'the receiver recovers when the port is released');
    } finally {
        await postSettings({ syncProvider: 'none', syncOscPort: 9001, syncOscMode: 'position' });
    }
});

test('a v3.0.1 settings file with the Pixera IP in syncHost loads it as the Pixera host', async () => {
    const oldDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-test-pixera-'));
    fs.writeFileSync(path.join(oldDir, 'settings.json'), JSON.stringify({ syncProvider: 'pixera', syncHost: '10.0.0.7' }));
    const port = PORT + 3;
    const base = `http://127.0.0.1:${port}`;
    const proc = spawn(process.execPath, ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, PORT: String(port), STP_DATA_DIR: oldDir, HOST: '127.0.0.1' },
        stdio: 'ignore',
    });
    try {
        let up = false;
        for (let i = 0; i < 40 && !up; i++) {
            try {
                await fetch(base + '/api/state', { signal: AbortSignal.timeout(500) });
                up = true;
            } catch (e) {
                await new Promise((r) => setTimeout(r, 250));
            }
        }
        assert.ok(up, 'the server must start with the old file');
        const s = await (await fetch(base + '/api/settings')).json();
        assert.strictEqual(s.syncHost, '10.0.0.7');
        assert.strictEqual(s.syncPixeraHost, '10.0.0.7');
    } finally {
        proc.kill();
        fs.rmSync(oldDir, { recursive: true, force: true });
    }
});

test('profile import of a v3.0.1 profile carries the Pixera IP over', async () => {
    const exported = await json('/api/profile/export');
    const profile = JSON.parse(JSON.stringify(exported.body));
    delete profile.settings.syncPixeraHost;
    profile.settings.syncProvider = 'pixera';
    profile.settings.syncHost = '10.0.0.8';
    try {
        const r = await api('/api/profile/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(profile),
        });
        assert.strictEqual(r.status, 200);
        const s = (await json('/api/settings')).body;
        assert.strictEqual(s.syncHost, '10.0.0.8');
        assert.strictEqual(s.syncPixeraHost, '10.0.0.8');
    } finally {
        await postSettings({ syncHost: exported.body.settings.syncHost, syncPixeraHost: exported.body.settings.syncPixeraHost });
    }
});

test('profile import of a v3.0.1 Resolume or null syncHost leaves the Pixera IP alone', async () => {
    const before = (await json('/api/settings')).body;
    await postSettings({ syncPixeraHost: '10.0.0.9' });
    try {
        for (const patch of [{ syncProvider: 'resolume', syncHost: '192.168.1.20' }, { syncProvider: 'none', syncHost: null }]) {
            const exported = await json('/api/profile/export');
            const profile = JSON.parse(JSON.stringify(exported.body));
            delete profile.settings.syncPixeraHost;
            Object.assign(profile.settings, patch);
            const r = await api('/api/profile/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(profile),
            });
            assert.strictEqual(r.status, 200);
            assert.strictEqual((await json('/api/settings')).body.syncPixeraHost, '10.0.0.9', JSON.stringify(patch));
        }
    } finally {
        await postSettings({ syncProvider: before.syncProvider, syncHost: before.syncHost, syncPixeraHost: before.syncPixeraHost });
    }
});

// --- phase 5: PIN by default, internal settings save, network addresses ---

// The routes that stay open when a PIN is set (everything else under /api asks for it). This is
// the reviewed list: adding a route to READ_ONLY_API in server.js means adding it here too, and
// the audit below fails when the two differ.
const READ_ONLY_ROUTES = [
    '/api/state', '/api/sync/state', '/api/messages', '/api/messages/full', '/api/presets',
    '/api/presets/default', '/api/agenda', '/api/audio', '/api/companion', '/api/log',
    '/api/log/export', '/api/profile/export', '/api/network', '/api/settings',
    '/api/logo/main', '/api/logo/timer2',
];

function serverSource() {
    return fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8').replace(/\r\n/g, '\n');
}

// every app.get/post/put/delete/patch('/api/...') in server.js; a route written in another form
// (template string, variable, router) would escape this audit, so those are counted and refused
function declaredApiRoutes() {
    const src = serverSource();
    const routes = [];
    const re = /app\.(get|post|put|delete|patch)\('(\/api\/[^']+)'/g;
    let m;
    while ((m = re.exec(src))) routes.push({ method: m[1].toUpperCase(), path: m[2] });
    const anyCall = (src.match(/\bapp\.(get|post|put|delete|patch|all)\(/g) || []).length;
    const routerCall = (src.match(/express\.Router\(|app\.route\(/g) || []).length;
    assert.strictEqual(anyCall, routes.length, 'every route is registered as app.<method>(\'/api/...\'): the audit reads them that way');
    assert.strictEqual(routerCall, 0, 'no router: the audit reads app.<method>(...) only');
    return routes;
}

// the READ_ONLY_API array of server.js, as the middleware uses it (paths are relative to /api)
function serverReadOnlyApi() {
    const m = /const READ_ONLY_API = \[([^\]]*)\]/.exec(serverSource());
    assert.ok(m, 'READ_ONLY_API is declared in server.js');
    return [...m[1].replace(/\/\/.*$/gm, '').matchAll(/'(\/[^']*)'/g)].map((x) => '/api' + x[1]);
}

// a route with :param needs concrete values to be called; a new parameter has to be added here
const PARAM_VALUES = { timer: ['main', 'timer2'] };

function concretePaths(routePath) {
    let out = [routePath];
    for (const name of (routePath.match(/:[A-Za-z_]+/g) || [])) {
        const values = PARAM_VALUES[name.slice(1)];
        assert.ok(values, 'give ' + name + ' concrete values in PARAM_VALUES to audit ' + routePath);
        out = out.flatMap((p) => values.map((v) => p.replace(name, v)));
    }
    return out;
}

function callRoute(method, urlPath) {
    return api(urlPath, method === 'POST' || method === 'PUT' || method === 'PATCH'
        ? { method, headers: { 'Content-Type': 'application/json' }, body: '{}' }
        : { method });
}

test('the open (read-only) set in server.js is the reviewed one, and each entry is a GET route', () => {
    const open = serverReadOnlyApi();
    assert.deepStrictEqual([...open].sort(), [...READ_ONLY_ROUTES].sort(),
        'READ_ONLY_API in server.js and READ_ONLY_ROUTES in this test must list the same routes');
    const routes = declaredApiRoutes().flatMap((r) => concretePaths(r.path).map((p) => r.method + ' ' + p));
    open.forEach((p) => assert.ok(routes.includes('GET ' + p), p + ' is in READ_ONLY_API but no GET route answers it'));
});

test('every /api route is either in READ_ONLY_API (GET) or answers 401 without the PIN', async () => {
    const routes = declaredApiRoutes();
    assert.ok(routes.length > 50, 'expected to find the API routes in server.js, got ' + routes.length);
    ['/api/network', '/api/messages/full', '/api/logo/:timer', '/api/timer2/mode', '/api/system/logo/upload']
        .forEach((p) => assert.ok(routes.some((r) => r.path === p), p + ' is declared'));

    let r = await postSettings({ apiPin: '9876' });
    assert.strictEqual(r.status, 200);
    try {
        const variants = [
            (p) => p,
            (p) => p + '/',
            (p) => p.toUpperCase(),
            (p) => p.replace(/\/[a-z]/g, (c) => c.toUpperCase()) + '/',
        ];
        const open = [];
        for (const route of routes) {
            for (const concrete of concretePaths(route.path)) {
                const isOpen = route.method === 'GET' && serverReadOnlyApi().includes(concrete);
                for (const variant of variants) {
                    const url = variant(concrete);
                    const res = await callRoute(route.method, url);
                    if (isOpen) {
                        assert.notStrictEqual(res.status, 401, route.method + ' ' + url + ' is read-only and must stay open');
                    } else {
                        assert.strictEqual(res.status, 401, route.method + ' ' + url + ' must ask for the PIN');
                    }
                }
                if (isOpen) {
                    open.push(concrete);
                    // open for GET/HEAD only: the same path with another method asks for the PIN
                    assert.strictEqual((await callRoute('POST', concrete)).status, 401, 'POST ' + concrete + ' must ask for the PIN');
                }
            }
        }
        assert.deepStrictEqual(open.sort(), [...READ_ONLY_ROUTES].sort(), 'every open route was exercised');
        // a path nobody declared is not open by accident
        assert.strictEqual((await api('/api/not-a-route')).status, 401);
        assert.strictEqual((await api('/api/logo/other')).status, 401, 'only the two real logos are open, not any value of :timer');
    } finally {
        r = await postSettings({ apiPin: '' }, '?pin=9876');
        assert.strictEqual(r.status, 200);
    }
    assert.strictEqual((await json('/api/settings')).body.apiPinEnabled, false);
});

test('the read-only routes still work with a PIN set, and a PIN opens the rest', async () => {
    await postSettings({ apiPin: '9876' });
    try {
        for (const p of READ_ONLY_ROUTES) {
            const status = (await api(p)).status;
            // a logo answers 404 while there is none; the logo tests check the image itself
            if (p.startsWith('/api/logo/')) assert.notStrictEqual(status, 401, p + ' answers without a PIN');
            else assert.strictEqual(status, 200, p + ' answers without a PIN');
        }
        assert.strictEqual((await api('/api/reset?sec=5')).status, 401);
        assert.strictEqual((await api('/api/reset?sec=5&pin=9876')).status, 200);
        const viaHeader = await api('/api/reset?sec=6', { headers: { 'x-pin': '9876' } });
        assert.strictEqual(viaHeader.status, 200);
        assert.strictEqual((await api('/api/reset?sec=5&pin=0000')).status, 401);
    } finally {
        await postSettings({ apiPin: '' }, '?pin=9876');
    }
});

test('GET /api/network returns the port and the IPv4 addresses of this computer', async () => {
    const r = await json('/api/network');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.port, PORT);
    assert.ok(Array.isArray(r.body.addresses));
    r.body.addresses.forEach((a) => {
        assert.strictEqual(typeof a, 'string');
        assert.match(a, /^\d{1,3}(\.\d{1,3}){3}$/, 'IPv4 only');
        assert.notStrictEqual(a, '127.0.0.1', 'internal addresses are left out');
    });
    const expected = [];
    Object.values(os.networkInterfaces()).forEach((list) => (list || []).forEach((i) => {
        if (i.family === 'IPv4' && !i.internal) expected.push(i.address);
    }));
    assert.deepStrictEqual([...r.body.addresses].sort(), expected.sort());
});

test('applyInternalSettings saves what is valid, ignores the PIN and tells what it refused', async () => {
    // server.js starts listening when it is required, so it runs in a child process of its own;
    // the script calls applyInternalSettings from inside that process and then asks its HTTP API
    const port = PORT + 1;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-internal-'));
    const script = `
        const s = require('./server.js');
        (async () => {
            const out = {};
            s.getSettings().apiPin = '1357';
            out.exported = typeof s.applyInternalSettings;
            out.result = s.applyInternalSettings({ presenterWindowX: 10, timerX: 99999 });
            out.empty = s.applyInternalSettings({});
            const base = 'http://127.0.0.1:${port}';
            const got = await fetch(base + '/api/settings');
            out.status = got.status;
            out.settings = await got.json();
            const post = await fetch(base + '/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"timerY": 1}' });
            out.postStatus = post.status;
            console.log('RESULT ' + JSON.stringify(out));
            setInterval(() => {}, 1000);
        })().catch((e) => { console.error(e); process.exit(1); });
    `;
    try {
        const stdout = await new Promise((resolve, reject) => {
            const child = spawn(process.execPath, ['-e', script], {
                cwd: path.join(__dirname, '..'),
                env: { ...process.env, PORT: String(port), STP_DATA_DIR: dir, HOST: '127.0.0.1' },
            });
            let out = '';
            let err = '';
            child.stdout.on('data', (d) => { out += d; });
            child.stderr.on('data', (d) => { err += d; });
            const timer = setTimeout(() => { child.kill(); reject(new Error('child timed out: ' + err)); }, 15000);
            // the answer is the RESULT line; the parent ends the child itself, because on Windows
            // process.exit() with open fetch sockets can abort libuv (exit code 3221226505)
            child.stdout.on('data', () => {
                if (!/^RESULT /m.test(out)) return;
                clearTimeout(timer);
                child.kill();
                resolve(out);
            });
            child.on('exit', (code) => {
                clearTimeout(timer);
                reject(new Error('child exited with ' + code + ' before answering: ' + err + out));
            });
        });
        const out = JSON.parse(stdout.split('\n').find((l) => l.startsWith('RESULT ')).slice(7));
        assert.strictEqual(out.exported, 'function');
        assert.deepStrictEqual(out.result.value, { presenterWindowX: 10 });
        assert.strictEqual(out.result.errors.length, 1);
        assert.match(out.result.errors[0], /timerX/);
        assert.deepStrictEqual(out.empty, { value: {}, errors: [] });
        assert.strictEqual(out.status, 200);
        assert.strictEqual(out.settings.presenterWindowX, 10, 'saved although a PIN is set');
        assert.strictEqual(out.settings.apiPinEnabled, true);
        assert.notStrictEqual(out.settings.timerX, 99999, 'the invalid value was not applied');
        assert.strictEqual(out.postStatus, 401, 'the HTTP route still asks for the PIN');
        const saved = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
        assert.strictEqual(saved.presenterWindowX, 10, 'written to settings.json');
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

// --- switching a timer off while it runs (phase 6) ---

// start each timer through its own endpoint; reset first so the main timer has time to run
const BUSY_CASES = [
    { key: 'mainTimerEnabled', timer: 'main', start: ['/api/reset?sec=300', '/api/start'], pause: '/api/pause' },
    { key: 'timer2Enabled', timer: 'timer2', start: ['/api/timer2/reset?sec=300', '/api/timer2/start'], pause: '/api/timer2/pause' },
    { key: 'syncEnabled', timer: 'sync', start: ['/api/sync/start'], pause: '/api/sync/pause' },
];

test('POST /api/settings refuses switching off a running timer and names it', async () => {
    for (const c of BUSY_CASES) {
        for (const p of c.start) await api(p);
        try {
            const before = await json('/api/settings');
            assert.strictEqual(before.body[c.key], true, c.key + ' starts on');

            // the refusal is for the whole request: the other valid key must not be stored either
            const r = await postSettings({ [c.key]: false, timerX: 12 });
            assert.strictEqual(r.status, 400, c.key);
            assert.deepStrictEqual(r.body, { error: 'timer_busy', timer: c.timer });
            const s = await json('/api/settings');
            assert.strictEqual(s.body[c.key], true, c.key + ' stays on');
            assert.strictEqual(s.body.timerX, before.body.timerX);
            assert.notStrictEqual(settingsOnDisk()[c.key], false);
        } finally {
            await api(c.pause);
        }
        // stopped: the same request goes through
        const ok = await postSettings({ [c.key]: false });
        assert.strictEqual(ok.status, 200, c.key + ' after pause');
        assert.strictEqual(ok.body[c.key], false);
        assert.strictEqual(settingsOnDisk()[c.key], false);
        await postSettings({ [c.key]: true });
    }
});

test('switching a timer on is never refused', async () => {
    const originalX = (await json('/api/settings')).body.timerX;
    for (const c of BUSY_CASES) {
        for (const p of c.start) await api(p);
        try {
            // on while running, and on again (a no-change request), is fine
            let r = await postSettings({ [c.key]: true });
            assert.strictEqual(r.status, 200, c.key);
            assert.strictEqual(r.body[c.key], true);
            // a running timer does not block other settings either
            r = await postSettings({ timerX: 41 });
            assert.strictEqual(r.status, 200, c.key);
        } finally {
            await api(c.pause);
        }
        // switched off while stopped, then back on while another timer runs
        await postSettings({ [c.key]: false });
        for (const p of c.start) await api(p);
        try {
            const r = await postSettings({ [c.key]: true });
            assert.strictEqual(r.status, 200, c.key + ' on while running');
            assert.strictEqual(r.body[c.key], true);
        } finally {
            await api(c.pause);
        }
    }
    await postSettings({ timerX: originalX });
});

// --- phase 6: one logo per timer, served as an image, the state carries a version only ---

const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const PNG_URL = 'data:image/png;base64,' + PNG_B64;
const JPG_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

function uploadLogo(timer, image, query = '') {
    return api('/api/system/logo/upload' + (timer ? '?timer=' + timer : '') + query, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image }),
    });
}

async function clearLogos() {
    await api('/api/system/logo/clear?timer=main');
    await api('/api/system/logo/clear?timer=timer2');
}

test('state carries a logo version per timer and never the image', async () => {
    await clearLogos();
    try {
        let s = (await json('/api/state')).body;
        assert.deepStrictEqual(s.logo, { main: 0, timer2: 0 });
        assert.strictEqual('logoData' in s, false);

        assert.strictEqual((await uploadLogo('main', PNG_URL)).status, 200);
        s = (await json('/api/state')).body;
        assert.ok(s.logo.main > 0);
        assert.strictEqual(s.logo.timer2, 0);
        assert.strictEqual('logoData' in s, false);
        assert.ok(!JSON.stringify(s).includes(PNG_B64), 'the image must not travel in the state');

        // the upload without ?timer= is the main logo
        await clearLogos();
        assert.strictEqual((await uploadLogo(null, PNG_URL)).status, 200);
        s = (await json('/api/state')).body;
        assert.ok(s.logo.main > 0);
        assert.strictEqual(s.logo.timer2, 0);
    } finally {
        await clearLogos();
    }
});

test('GET /api/logo/main returns the uploaded image with its content type', async () => {
    await clearLogos();
    try {
        assert.strictEqual((await api('/api/logo/main')).status, 404, 'no logo yet');
        await uploadLogo('main', PNG_URL);
        let r = await api('/api/logo/main');
        assert.strictEqual(r.status, 200);
        assert.match(r.headers.get('content-type'), /^image\/png/);
        assert.ok(Buffer.from(await r.arrayBuffer()).equals(Buffer.from(PNG_B64, 'base64')));
        assert.strictEqual((await api('/api/logo/timer2')).status, 404);

        await uploadLogo('timer2', JPG_URL);
        r = await api('/api/logo/timer2');
        assert.strictEqual(r.status, 200);
        assert.match(r.headers.get('content-type'), /^image\/jpeg/);
        // the main logo is untouched by the second one
        assert.match((await api('/api/logo/main')).headers.get('content-type'), /^image\/png/);
        assert.strictEqual((await api('/api/logo/other')).status, 404, 'an unknown timer has no logo');
    } finally {
        await clearLogos();
    }
});

test('the logo is readable with a PIN set and cannot be changed without it', async () => {
    await clearLogos();
    await uploadLogo('main', PNG_URL);
    await uploadLogo('timer2', PNG_URL);
    await postSettings({ apiPin: '2468' });
    try {
        assert.strictEqual((await api('/api/logo/main')).status, 200);
        assert.strictEqual((await api('/api/logo/timer2')).status, 200);
        assert.notStrictEqual((await api('/api/logo/Main/')).status, 401, 'the allowlist compares in lower case');
        assert.strictEqual((await uploadLogo('main', JPG_URL)).status, 401);
        assert.strictEqual((await api('/api/system/logo/clear?timer=main')).status, 401);
        assert.match((await api('/api/logo/main')).headers.get('content-type'), /^image\/png/, 'still the old logo');
        assert.strictEqual((await uploadLogo('main', JPG_URL, '&pin=2468')).status, 200);
        assert.match((await api('/api/logo/main')).headers.get('content-type'), /^image\/jpeg/);
    } finally {
        await postSettings({ apiPin: '' }, '?pin=2468');
        await clearLogos();
    }
});

test('upload refuses what is not an image data URL, and an unknown timer', async () => {
    await clearLogos();
    try {
        const bad = ['hello', 'data:text/html;base64,PGI+', 'data:image/png,abc', 'http://x/y.png', '', 42, null];
        for (const image of bad) {
            assert.strictEqual((await uploadLogo('main', image)).status, 400, JSON.stringify(image));
        }
        assert.strictEqual((await api('/api/system/logo/upload?timer=main', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
        })).status, 400);
        assert.strictEqual((await uploadLogo('timer3', PNG_URL)).status, 400);
        assert.strictEqual((await uploadLogo('', PNG_URL, '?timer=')).status, 400);
        assert.strictEqual((await api('/api/system/logo/clear?timer=timer3')).status, 400);
        const s = (await json('/api/state')).body;
        assert.deepStrictEqual(s.logo, { main: 0, timer2: 0 }, 'nothing was stored');
        // svg and other image types are accepted
        assert.strictEqual((await uploadLogo('timer2', 'data:image/svg+xml;base64,PHN2Zy8+')).status, 200);
    } finally {
        await clearLogos();
    }
});

test('the logo version changes when the logo changes and returns to 0 when cleared', async () => {
    await clearLogos();
    try {
        await uploadLogo('main', PNG_URL);
        const v1 = (await json('/api/state')).body.logo.main;
        await uploadLogo('main', PNG_URL);
        const v2 = (await json('/api/state')).body.logo.main;
        assert.ok(v1 > 0 && v2 > v1, 'a new upload is a new version');
        await uploadLogo('timer2', PNG_URL);
        const s = (await json('/api/state')).body.logo;
        assert.strictEqual(s.main, v2, 'the other timer does not change this version');
        assert.ok(s.timer2 > v2);

        assert.strictEqual((await api('/api/system/logo/clear?timer=main')).status, 200);
        let l = (await json('/api/state')).body.logo;
        assert.strictEqual(l.main, 0);
        assert.strictEqual(l.timer2, s.timer2);
        assert.strictEqual((await api('/api/logo/main')).status, 404);
        // clear without ?timer= is the main logo
        await uploadLogo('main', PNG_URL);
        await api('/api/system/logo/clear');
        l = (await json('/api/state')).body.logo;
        assert.strictEqual(l.main, 0);
        assert.strictEqual(l.timer2, s.timer2);
    } finally {
        await clearLogos();
    }
});

test('profile export and import carry both logos; an old profile without logo2Data still imports', async () => {
    await clearLogos();
    try {
        await uploadLogo('main', PNG_URL);
        await uploadLogo('timer2', JPG_URL);
        const profile = (await json('/api/profile/export')).body;
        assert.strictEqual(profile.logoData, PNG_URL);
        assert.strictEqual(profile.logo2Data, JPG_URL);

        await clearLogos();
        let r = await api('/api/profile/import', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile),
        });
        assert.strictEqual(r.status, 200);
        let l = (await json('/api/state')).body.logo;
        assert.ok(l.main > 0 && l.timer2 > 0);
        assert.match((await api('/api/logo/main')).headers.get('content-type'), /^image\/png/);
        assert.match((await api('/api/logo/timer2')).headers.get('content-type'), /^image\/jpeg/);

        // a profile exported by v3 has logoData only: the main logo is replaced, the second is left alone
        const old = { ...profile, logoData: JPG_URL };
        delete old.logo2Data;
        r = await api('/api/profile/import', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(old),
        });
        assert.strictEqual(r.status, 200);
        assert.match((await api('/api/logo/main')).headers.get('content-type'), /^image\/jpeg/);
        assert.strictEqual((await api('/api/logo/timer2')).status, 200);

        // an empty logo2Data clears the second logo, an invalid one is ignored
        await api('/api/profile/import', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ logo2Data: 'not an image' }),
        });
        assert.strictEqual((await api('/api/logo/timer2')).status, 200);
        await api('/api/profile/import', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ logo2Data: '' }),
        });
        assert.strictEqual((await api('/api/logo/timer2')).status, 404);
        l = (await json('/api/state')).body.logo;
        assert.strictEqual(l.timer2, 0);
        assert.ok(l.main > 0);
    } finally {
        await clearLogos();
    }
});

test('logo.json written by v3 still loads as the main logo', async () => {
    const port = PORT + 2;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-logo-v3-'));
    fs.writeFileSync(path.join(dir, 'logo.json'), JSON.stringify({ image: PNG_URL }));
    const child = spawn(process.execPath, ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, PORT: String(port), STP_DATA_DIR: dir, HOST: '127.0.0.1' },
        stdio: 'ignore',
    });
    try {
        let up = false;
        for (let i = 0; i < 40 && !up; i++) {
            try {
                await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(500) });
                up = true;
            } catch (e) {
                await new Promise((r) => setTimeout(r, 250));
            }
        }
        assert.ok(up, 'second server did not start');
        const s = await (await fetch(`http://127.0.0.1:${port}/api/state`)).json();
        assert.ok(s.logo.main > 0);
        assert.strictEqual(s.logo.timer2, 0);
        const img = await fetch(`http://127.0.0.1:${port}/api/logo/main`);
        assert.strictEqual(img.status, 200);
        assert.match(img.headers.get('content-type'), /^image\/png/);
        assert.strictEqual((await fetch(`http://127.0.0.1:${port}/api/logo/timer2`)).status, 404);
    } finally {
        child.kill();
        await new Promise((r) => setTimeout(r, 200));
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

// --- phase 6: messages with a destination, secondary logo mode ---

async function importMessages(texts, targets) {
    const body = { quickMessages: texts };
    if (targets) body.quickMessageTargets = targets;
    const r = await api('/api/profile/import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.strictEqual(r.status, 200);
}

async function withMessages(texts, targets, fn) {
    const saved = (await json('/api/profile/export')).body;
    await importMessages(texts, targets);
    await api('/api/message/hide?target=both');
    await api('/api/message/set?text=&target=both');
    try {
        await fn();
    } finally {
        await importMessages(saved.quickMessages, saved.quickMessageTargets);
        await api('/api/message/hide?target=both');
        await api('/api/message/set?text=&target=both');
    }
}

test('a message set and shown on the secondary does not show on the main', async () => {
    await withMessages([], [], async () => {
        assert.strictEqual((await api('/api/message/set?text=' + encodeURIComponent('For the stage') + '&target=timer2')).status, 200);
        assert.strictEqual((await api('/api/message/toggle?target=timer2')).status, 200);
        let s = (await json('/api/state')).body;
        assert.strictEqual(s.timer2.message, 'For the stage');
        assert.strictEqual(s.timer2.showMessage, true);
        assert.strictEqual(s.message, '');
        assert.strictEqual(s.showMessage, false);
        assert.strictEqual((await json('/api/companion')).body.msg_active, false, 'msg_active is the main only');

        // no target: the Main Timer, exactly as before
        await api('/api/message/set?text=Main%20text');
        await api('/api/message/toggle');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.message, 'Main text');
        assert.strictEqual(s.showMessage, true);
        assert.strictEqual(s.timer2.message, 'For the stage');
        assert.strictEqual((await json('/api/companion')).body.msg_active, true);

        await api('/api/message/hide?target=timer2');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.timer2.showMessage, false);
        assert.strictEqual(s.showMessage, true, 'hiding the secondary leaves the main alone');
        await api('/api/message/hide');
        assert.strictEqual((await json('/api/state')).body.showMessage, false);
    });
});

test('toggle with target=both shows both, and hide with target=both hides both', async () => {
    await withMessages([], [], async () => {
        await api('/api/message/set?text=All&target=both');
        let s = (await json('/api/state')).body;
        assert.strictEqual(s.message, 'All');
        assert.strictEqual(s.timer2.message, 'All');

        let r = await api('/api/message/toggle?target=both');
        assert.strictEqual(await r.text(), 'Message Shown');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.showMessage, true);
        assert.strictEqual(s.timer2.showMessage, true);

        // both shown: toggling hides both
        r = await api('/api/message/toggle?target=both');
        assert.strictEqual(await r.text(), 'Message Hidden');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.showMessage, false);
        assert.strictEqual(s.timer2.showMessage, false);

        // only one shown: toggling shows both
        await api('/api/message/toggle?target=timer2');
        await api('/api/message/toggle?target=both');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.showMessage, true);
        assert.strictEqual(s.timer2.showMessage, true);

        await api('/api/message/hide?target=both');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.showMessage, false);
        assert.strictEqual(s.timer2.showMessage, false);
    });
});

test('message/trigger without a target uses the saved destination of that message', async () => {
    await withMessages([], [], async () => {
        await api('/api/messages/add?text=' + encodeURIComponent('Back stage') + '&target=timer2');
        await api('/api/messages/add?text=' + encodeURIComponent('Everyone') + '&target=both');
        await api('/api/messages/add?text=' + encodeURIComponent('Only main'));
        const full = (await json('/api/messages/full')).body;
        assert.deepStrictEqual(full, [
            { text: 'Back stage', target: 'timer2' },
            { text: 'Everyone', target: 'both' },
            { text: 'Only main', target: 'main' },
        ]);

        assert.strictEqual((await api('/api/message/trigger?index=0')).status, 200);
        let s = (await json('/api/state')).body;
        assert.strictEqual(s.timer2.message, 'Back stage');
        assert.strictEqual(s.timer2.showMessage, true);
        assert.strictEqual(s.showMessage, false);
        assert.strictEqual(s.message, '');

        await api('/api/message/hide?target=both');
        await api('/api/message/trigger?index=1');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.message, 'Everyone');
        assert.strictEqual(s.timer2.message, 'Everyone');
        assert.ok(s.showMessage && s.timer2.showMessage);

        // an explicit target wins over the saved destination
        await api('/api/message/hide?target=both');
        await api('/api/message/trigger?index=0&target=main');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.message, 'Back stage');
        assert.strictEqual(s.showMessage, true);
        assert.strictEqual(s.timer2.showMessage, false);

        assert.strictEqual((await api('/api/message/trigger?index=9')).status, 400);
    });
});

test('a legacy messages.json of strings loads with destination main', async () => {
    const port = PORT + 4;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-msg-legacy-'));
    fs.writeFileSync(path.join(dir, 'messages.json'), JSON.stringify(['Wrap Up Now', 'Speak Up']));
    const child = spawn(process.execPath, ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, PORT: String(port), STP_DATA_DIR: dir, HOST: '127.0.0.1' },
        stdio: 'ignore',
    });
    try {
        let up = false;
        for (let i = 0; i < 40 && !up; i++) {
            try {
                await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(500) });
                up = true;
            } catch (e) {
                await new Promise((r) => setTimeout(r, 250));
            }
        }
        assert.ok(up, 'second server did not start');
        const base = `http://127.0.0.1:${port}`;
        assert.deepStrictEqual(await (await fetch(base + '/api/messages/full')).json(), [
            { text: 'Wrap Up Now', target: 'main' },
            { text: 'Speak Up', target: 'main' },
        ]);
        assert.deepStrictEqual(await (await fetch(base + '/api/messages')).json(), ['Wrap Up Now', 'Speak Up']);
        // the new shape is what gets saved
        await fetch(base + '/api/messages/add?text=Next&target=timer2');
        assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'messages.json'), 'utf8')), [
            { text: 'Wrap Up Now', target: 'main' },
            { text: 'Speak Up', target: 'main' },
            { text: 'Next', target: 'timer2' },
        ]);
    } finally {
        child.kill();
        await new Promise((r) => setTimeout(r, 200));
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('GET /api/messages still returns strings', async () => {
    await withMessages(['One', 'Two'], ['timer2', 'both'], async () => {
        const r = await json('/api/messages');
        assert.deepStrictEqual(r.body, ['One', 'Two']);
        assert.deepStrictEqual((await json('/api/companion')).body.messages, ['One', 'Two']);
        const full = await json('/api/messages/full');
        assert.deepStrictEqual(full.body, [{ text: 'One', target: 'timer2' }, { text: 'Two', target: 'both' }]);
    });
});

test('messages/edit can change only the destination', async () => {
    await withMessages(['Keep me'], ['main'], async () => {
        let r = await api('/api/messages/edit?index=0&target=timer2');
        assert.strictEqual(r.status, 200);
        assert.deepStrictEqual((await json('/api/messages/full')).body, [{ text: 'Keep me', target: 'timer2' }]);

        // only the text: the destination stays
        await api('/api/messages/edit?index=0&text=' + encodeURIComponent('New words'));
        assert.deepStrictEqual((await json('/api/messages/full')).body, [{ text: 'New words', target: 'timer2' }]);

        // both at once
        await api('/api/messages/edit?index=0&text=Third&target=both');
        assert.deepStrictEqual((await json('/api/messages/full')).body, [{ text: 'Third', target: 'both' }]);

        // neither is refused
        r = await api('/api/messages/edit?index=0');
        assert.strictEqual(r.status, 400);
        assert.deepStrictEqual((await json('/api/messages/full')).body, [{ text: 'Third', target: 'both' }]);
    });
});

test('quick messages keep the maximum of 5 and the duplicate text rule', async () => {
    await withMessages([], [], async () => {
        await api('/api/messages/add?text=A');
        await api('/api/messages/add?text=A&target=timer2');
        assert.deepStrictEqual((await json('/api/messages')).body, ['A'], 'the same text is not added twice');
        for (const t of ['B', 'C', 'D', 'E']) await api('/api/messages/add?text=' + t + '&target=both');
        assert.strictEqual((await api('/api/messages/add?text=F')).status, 400);
        assert.strictEqual((await json('/api/messages')).body.length, 5);
        await api('/api/messages/remove?index=0');
        assert.deepStrictEqual((await json('/api/messages/full')).body.map((m) => m.text), ['B', 'C', 'D', 'E']);
    });
});

test('an invalid target is refused with 400 and changes nothing', async () => {
    await withMessages(['Fixed'], ['main'], async () => {
        await api('/api/message/set?text=Before&target=both');
        const before = (await json('/api/state')).body;
        const messagesBefore = (await json('/api/messages/full')).body;
        const bad = [
            '/api/message/set?text=Nope&target=third',
            '/api/message/toggle?target=third',
            '/api/message/hide?target=third',
            '/api/message/trigger?index=0&target=third',
            '/api/messages/add?text=Nope&target=third',
            '/api/messages/edit?index=0&text=Nope&target=third',
            '/api/message/set?text=Nope&target=',
            '/api/message/toggle?target=MAIN',
        ];
        for (const url of bad) {
            assert.strictEqual((await api(url)).status, 400, url);
        }
        const after = (await json('/api/state')).body;
        assert.strictEqual(after.message, before.message);
        assert.strictEqual(after.showMessage, before.showMessage);
        assert.strictEqual(after.timer2.message, before.timer2.message);
        assert.strictEqual(after.timer2.showMessage, before.timer2.showMessage);
        assert.deepStrictEqual((await json('/api/messages/full')).body, messagesBefore);
    });
});

test('/api/messages/full is readable with a PIN set; message/set is not', async () => {
    await postSettings({ apiPin: '5678' });
    try {
        assert.strictEqual((await api('/api/messages/full')).status, 200);
        assert.strictEqual((await api('/api/messages')).status, 200);
        assert.strictEqual((await api('/api/message/set?text=x&target=timer2')).status, 401);
        assert.strictEqual((await api('/api/messages/full', { method: 'POST' })).status, 401, 'only the GET is open');
        assert.strictEqual((await api('/api/message/set?text=x&target=timer2&pin=5678')).status, 200);
    } finally {
        await postSettings({ apiPin: '' }, '?pin=5678');
        await api('/api/message/set?text=&target=both');
    }
    assert.strictEqual((await json('/api/settings')).body.apiPinEnabled, false);
});

test('messages are announced to the pages as strings (messagesUpdate) and as objects (messagesFull)', async () => {
    await withMessages([], [], async () => {
        // socket.io-client is not a dependency: speak the wire protocol over a plain WebSocket
        const ws = new WebSocket(`ws://127.0.0.1:${PORT}/socket.io/?EIO=4&transport=websocket`);
        const seen = { update: [], full: [] };
        ws.onmessage = (ev) => {
            const data = String(ev.data);
            if (data === '2') return ws.send('3');
            if (data.startsWith('0')) return ws.send('40');
            if (!data.startsWith('42')) return;
            const [name, payload] = JSON.parse(data.slice(2));
            if (name === 'messagesUpdate') seen.update.push(payload);
            if (name === 'messagesFull') seen.full.push(payload);
        };
        try {
            await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
            for (let i = 0; i < 20 && !(seen.update.length && seen.full.length); i++) {
                await new Promise((r) => setTimeout(r, 100));
            }
            assert.ok(seen.update.length >= 1 && seen.full.length >= 1, 'both are sent on connect');
            seen.update.length = 0;
            seen.full.length = 0;
            await api('/api/messages/add?text=Ping&target=timer2');
            for (let i = 0; i < 20 && !(seen.update.length && seen.full.length); i++) {
                await new Promise((r) => setTimeout(r, 100));
            }
            assert.deepStrictEqual(seen.update.at(-1), ['Ping']);
            assert.deepStrictEqual(seen.full.at(-1), [{ text: 'Ping', target: 'timer2' }]);
        } finally {
            ws.close();
        }
    });
});

test('timer2/mode accepts logo and refuses unknown modes', async () => {
    await api('/api/timer2/mode?set=countdown');
    await api('/api/timer2/reset?sec=90');
    await api('/api/timer2/start');
    try {
        let r = await api('/api/timer2/mode?set=logo');
        assert.strictEqual(r.status, 200);
        let t = (await json('/api/state')).body.timer2;
        assert.strictEqual(t.mode, 'logo');
        assert.strictEqual(t.isRunning, false, 'the secondary stops');
        assert.ok(t.timeLeft > 80 && t.timeLeft <= 90, 'its time is kept, got ' + t.timeLeft);
        assert.strictEqual(t.initialTime, 90);

        r = await api('/api/timer2/mode?set=agenda');
        assert.strictEqual(r.status, 400);
        assert.strictEqual((await api('/api/timer2/mode?set=prestart')).status, 400);
        assert.strictEqual((await api('/api/timer2/mode')).status, 400);
        assert.strictEqual((await json('/api/state')).body.timer2.mode, 'logo');

        // a running secondary in logo mode does not tick
        await api('/api/timer2/start');
        await new Promise((r) => setTimeout(r, 1300));
        t = (await json('/api/state')).body.timer2;
        assert.strictEqual(t.timeLeft, (await json('/api/state')).body.timer2.timeLeft);
        assert.ok(t.timeLeft > 80);
    } finally {
        await api('/api/timer2/mode?set=countdown');
        await api('/api/timer2/reset?sec=600');
    }
});

test('profile export carries quickMessageTargets; import without it sets every destination to main', async () => {
    await withMessages(['P1', 'P2', 'P3'], ['timer2', 'both', 'main'], async () => {
        const profile = (await json('/api/profile/export')).body;
        assert.deepStrictEqual(profile.quickMessages, ['P1', 'P2', 'P3']);
        assert.deepStrictEqual(profile.quickMessageTargets, ['timer2', 'both', 'main']);

        // the roundtrip keeps the destinations
        await importMessages(['X'], ['main']);
        await importMessages(profile.quickMessages, profile.quickMessageTargets);
        assert.deepStrictEqual((await json('/api/messages/full')).body, [
            { text: 'P1', target: 'timer2' }, { text: 'P2', target: 'both' }, { text: 'P3', target: 'main' },
        ]);

        // a profile from v3/v4 has no quickMessageTargets
        const old = { ...profile };
        delete old.quickMessageTargets;
        const r = await api('/api/profile/import', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(old),
        });
        assert.strictEqual(r.status, 200);
        assert.deepStrictEqual((await json('/api/messages/full')).body, [
            { text: 'P1', target: 'main' }, { text: 'P2', target: 'main' }, { text: 'P3', target: 'main' },
        ]);

        // an invalid or short list of destinations falls back to main per message
        await importMessages(['Q1', 'Q2', 'Q3'], ['timer2', 'bogus']);
        assert.deepStrictEqual((await json('/api/messages/full')).body.map((m) => m.target), ['timer2', 'main', 'main']);
    });
});

// --- fix pass after the final review of phase 6 ---

function importProfile(body) {
    return api('/api/profile/import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
}

test('fix I-1: a profile import cannot switch off a running timer, it keeps the rest of the settings', async () => {
    for (const c of BUSY_CASES) {
        for (const p of c.start) await api(p);
        const originalX = (await json('/api/settings')).body.timerX;
        try {
            const r = await importProfile({ settings: { [c.key]: false, timerX: 37 } });
            assert.strictEqual(r.status, 200, 'an import does not fail for it: ' + c.key);
            const s = (await json('/api/settings')).body;
            assert.strictEqual(s[c.key], true, c.key + ' stays on while running');
            assert.strictEqual(s.timerX, 37, 'the rest of the profile is imported');
            assert.notStrictEqual(settingsOnDisk()[c.key], false);
        } finally {
            await api(c.pause);
            await postSettings({ timerX: originalX });
        }
        // stopped: the same import switches it off
        assert.strictEqual((await importProfile({ settings: { [c.key]: false } })).status, 200);
        assert.strictEqual((await json('/api/settings')).body[c.key], false, c.key + ' after pause');
        await postSettings({ [c.key]: true });
    }
});

test('fix I-1: an import that switches off two running timers keeps both on', async () => {
    await api('/api/reset?sec=300');
    await api('/api/start');
    await api('/api/timer2/reset?sec=300');
    await api('/api/timer2/start');
    try {
        const r = await importProfile({ settings: { mainTimerEnabled: false, timer2Enabled: false, syncEnabled: false } });
        assert.strictEqual(r.status, 200);
        const s = (await json('/api/settings')).body;
        assert.strictEqual(s.mainTimerEnabled, true);
        assert.strictEqual(s.timer2Enabled, true);
        assert.strictEqual(s.syncEnabled, false, 'the sync timer is not running, so it is switched off');
    } finally {
        await api('/api/pause');
        await api('/api/timer2/pause');
        await postSettings({ syncEnabled: true });
    }
});

test('fix I-3: message/hide without a target hides every timer, with a target only that one', async () => {
    await withMessages([], [], async () => {
        await api('/api/messages/add?text=' + encodeURIComponent('A and B') + '&target=both');
        // what a Companion slot sends, then what the Companion hide action sends
        await api('/api/message/trigger?index=0');
        let s = (await json('/api/state')).body;
        assert.ok(s.showMessage && s.timer2.showMessage);
        assert.strictEqual((await api('/api/message/hide')).status, 200);
        s = (await json('/api/state')).body;
        assert.strictEqual(s.showMessage, false);
        assert.strictEqual(s.timer2.showMessage, false, 'the hide with no target clears the secondary too');

        // a message that went to B alone is cleared as well
        await api('/api/message/trigger?index=0&target=timer2');
        await api('/api/message/hide');
        assert.strictEqual((await json('/api/state')).body.timer2.showMessage, false);

        // an explicit target hides only that one
        await api('/api/message/trigger?index=0&target=both');
        await api('/api/message/hide?target=main');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.showMessage, false);
        assert.strictEqual(s.timer2.showMessage, true);
        await api('/api/message/hide?target=timer2');
        await api('/api/message/trigger?index=0&target=both');
        await api('/api/message/hide?target=timer2');
        s = (await json('/api/state')).body;
        assert.strictEqual(s.showMessage, true);
        assert.strictEqual(s.timer2.showMessage, false);
    });
});

// starts a server over a data dir, reads the logo versions from its state and stops it again
async function logoVersionsAfterStart(dir, port) {
    const child = spawn(process.execPath, ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, PORT: String(port), STP_DATA_DIR: dir, HOST: '127.0.0.1' },
        stdio: 'ignore',
    });
    try {
        for (let i = 0; i < 40; i++) {
            try {
                const r = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(500) });
                return (await r.json()).logo;
            } catch (e) {
                await new Promise((r) => setTimeout(r, 250));
            }
        }
        throw new Error('Server did not start');
    } finally {
        child.kill();
        await new Promise((r) => setTimeout(r, 200));
    }
}

test('fix I-4: the same stored logo gets a different version on each server start', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-logover-'));
    fs.writeFileSync(path.join(dir, 'logo.json'), JSON.stringify({ image: PNG_URL }));
    fs.writeFileSync(path.join(dir, 'logo2.json'), JSON.stringify({ image: JPG_URL }));
    try {
        const first = await logoVersionsAfterStart(dir, PORT + 20);
        const second = await logoVersionsAfterStart(dir, PORT + 20);
        assert.ok(first.main > 1 && first.timer2 > 1, 'not a small counter that restarts: ' + JSON.stringify(first));
        assert.notStrictEqual(second.main, first.main, 'a page left open across a restart must not reuse ?v=');
        assert.notStrictEqual(second.timer2, first.timer2);
        assert.ok(second.main > first.main && second.timer2 > first.timer2, 'and it only grows');
        assert.notStrictEqual(first.main, first.timer2);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('fix I-4: a clear then an upload gives a larger version, and a re-upload too', async () => {
    await clearLogos();
    try {
        await uploadLogo('main', PNG_URL);
        const v1 = (await json('/api/state')).body.logo.main;
        await api('/api/system/logo/clear?timer=main');
        assert.strictEqual((await json('/api/state')).body.logo.main, 0, '0 still means no logo');
        await uploadLogo('main', PNG_URL);
        const v2 = (await json('/api/state')).body.logo.main;
        assert.ok(v2 > v1, `${v2} > ${v1}`);
        await uploadLogo('main', PNG_URL);
        assert.ok((await json('/api/state')).body.logo.main > v2);
        // an import is a new version as well
        const profile = (await json('/api/profile/export')).body;
        const v3 = (await json('/api/state')).body.logo.main;
        await importProfile(profile);
        assert.ok((await json('/api/state')).body.logo.main > v3);
    } finally {
        await clearLogos();
    }
});

test('fix M-2: an image with an empty or zero-byte payload is refused with 400', async () => {
    await clearLogos();
    try {
        for (const image of ['data:image/png;base64,', 'data:image/png;base64,====', 'data:image/svg+xml;base64,\n']) {
            assert.strictEqual((await uploadLogo('main', image)).status, 400, JSON.stringify(image));
        }
        assert.deepStrictEqual((await json('/api/state')).body.logo, { main: 0, timer2: 0 }, 'nothing was stored');
        // an import ignores such a value as well
        await importProfile({ logoData: 'data:image/png;base64,' });
        assert.strictEqual((await json('/api/state')).body.logo.main, 0);
        assert.strictEqual((await uploadLogo('main', PNG_URL)).status, 200);
    } finally {
        await clearLogos();
    }
});

// --- /api/companion: the second timer, names and message destinations (Companion v4) ---

const V400_COMPANION_KEYS = [
    'time', 'running', 'msg_active', 'raw_seconds', 'over_time', 'mode', 'alertLevel', 'messages',
    'agendaActive', 'agendaName', 'agendaTimeLeft', 'agendaTotal', 'syncTime', 'syncTimeMs',
    'syncConnected', 'syncRunning', 'syncFollowing', 'syncSource',
];

test('companion endpoint keeps every field of v4.0.0', async () => {
    const r = await json('/api/companion');
    V400_COMPANION_KEYS.forEach((k) => assert.ok(k in r.body, 'missing ' + k));
});

test('companion endpoint carries the second timer', async () => {
    await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timer2Name: 'Stage B', timer2Enabled: true }),
    });
    await api('/api/timer2/mode?set=countdown');
    await api('/api/timer2/reset?sec=90');
    const { body } = await json('/api/companion');
    assert.strictEqual(body.timer2.raw_seconds, 90);
    assert.strictEqual(body.timer2.time, '01:30');
    assert.strictEqual(body.timer2.name, 'Stage B');
    assert.strictEqual(body.timer2.enabled, true);
    assert.strictEqual(body.timer2.running, false);
    assert.strictEqual(body.timer2.mode, 'countdown');
    assert.strictEqual(body.timer2.alertLevel, 'normal');
    assert.strictEqual(body.main.enabled, true);
    assert.strictEqual(typeof body.syncEnabled, 'boolean');
});

test('companion endpoint shows the message of each timer', async () => {
    await api('/api/message/hide');
    await api('/api/message/set?text=Hi&target=timer2');
    await api('/api/message/toggle?target=timer2');
    const { body } = await json('/api/companion');
    assert.strictEqual(body.timer2.message, 'Hi');
    assert.strictEqual(body.timer2.showMessage, true);
    assert.strictEqual(body.main.showMessage, false);
    await api('/api/message/hide');
});

test('companion endpoint lists the destination of every quick message', async () => {
    let list = (await json('/api/messages/full')).body;
    for (let i = list.length - 1; i >= 0; i--) await api('/api/messages/remove?index=' + i);
    await api('/api/messages/add?text=Alpha');
    await api('/api/messages/add?text=Beta&target=both');
    const { body } = await json('/api/companion');
    assert.deepStrictEqual(body.messages, ['Alpha', 'Beta']);
    assert.deepStrictEqual(body.messageTargets, ['main', 'both']);
});

test('companion endpoint reports a counting-up second timer', async () => {
    await api('/api/timer2/mode?set=countup');
    await api('/api/timer2/add?sec=5');
    const { body } = await json('/api/companion');
    assert.strictEqual(body.timer2.mode, 'countup');
    assert.strictEqual(body.timer2.raw_seconds, 5);
    assert.strictEqual(body.timer2.time, '00:05');
    assert.strictEqual(body.timer2.over_time, '');
    await api('/api/timer2/mode?set=countdown');
});
