// Generates the README screenshots (run with: node scripts/capture-screenshots.js)
// Starts a temporary server (temp data dir, port 32126), populates demo state,
// and captures the pages with Electron.

const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const BASE = 'http://127.0.0.1:32126';
const OUT = path.join(__dirname, '..', 'assets');

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function api(url, opts) {
    opts = opts || {};
    opts.signal = AbortSignal.timeout(8000);
    try {
        return await fetch(BASE + url, opts);
    } catch (e) {
        console.log('  API FAILED', url, e && e.message);
        throw e;
    }
}

let win = null;

async function capture(url, file, width, height, prep = null, delay = 1200) {
    if (!win) {
        win = new BrowserWindow({
            width,
            height,
            show: false,
            webPreferences: { backgroundThrottling: false, offscreen: true },
        });
    } else {
        win.setSize(width, height);
    }
    await win.loadURL(url);
    if (prep) {
        try { await win.webContents.executeJavaScript(prep); } catch (e) { console.error('prep error', e); }
    }
    await wait(delay);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, file), img.toPNG());
    console.log('captured', file);
}

app.whenReady().then(async () => {
    process.env.PORT = '32126';
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-shots-'));
    process.env.STP_DATA_DIR = dataDir;
    require('../server.js');
    await wait(800);

    // --- populate demo data ---
    await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            warningThreshold: 120,
            dangerThreshold: 30,
        }),
    });

    // v4: timer names (operator window only), a complete secondary timer and a logo for each
    const logoSvg = (label, color) => 'data:image/svg+xml;base64,' + Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">' +
        '<rect x="20" y="20" width="600" height="320" rx="28" fill="none" stroke="' + color + '" stroke-width="8"/>' +
        '<circle cx="320" cy="130" r="58" fill="none" stroke="' + color + '" stroke-width="10"/>' +
        '<path d="M320 130 L320 90 M320 130 L350 150" stroke="' + color + '" stroke-width="10" stroke-linecap="round"/>' +
        '<text x="320" y="270" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="46" font-weight="700" fill="' + color + '">' + label + '</text>' +
        '</svg>').toString('base64');
    await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            mainTimerName: 'Main Stage',
            timer2Name: 'Confidence Monitor',
            timer2BgColor: '#14243b',
            timer2ColorNormal: '#7dd3fc',
            timer2StatusIndicator: 'bar',
            timer2BarX: 50,
            timer2BarY: 86,
            timer2BarWidth: 70,
            timer2ShowClock: true,
            timer2ClockX: 84,
            timer2ClockY: 8,
        }),
    });
    for (const [timer, svg] of [['main', logoSvg('MAIN STAGE', '#ffffff')], ['timer2', logoSvg('CONFIDENCE', '#7dd3fc')]]) {
        await api('/api/system/logo/upload?timer=' + timer, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: svg }),
        });
    }

    // quick messages
    await api('/api/messages/add?text=' + encodeURIComponent('Wrap Up Now'));
    await api('/api/messages/add?text=' + encodeURIComponent('Q&A Starting'));
    await api('/api/messages/add?text=' + encodeURIComponent('5 Minutes Left'));
    await api('/api/messages/add?text=' + encodeURIComponent('Speak Up'));
    // each message keeps its own destination: 1 Main, 2 Second, 3 both
    await api('/api/messages/edit?index=1&target=timer2');
    await api('/api/messages/edit?index=2&target=both');

    // agenda
    await api('/api/agenda/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Opening', seconds: 900 }),
    });
    await api('/api/agenda/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Keynote', seconds: 2700 }),
    });
    await api('/api/agenda/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Q&A', seconds: 600 }),
    });

    // --- 1. GUI main (default) ---
    console.log('step 1');
    await api('/api/reset?sec=600');
    await api('/api/mode?set=countdown');
    await api('/api/timer2/reset?sec=480');
    await api('/api/timer2/start');
    await api('/api/message/set?text=' + encodeURIComponent('Please silence your phones') + '&target=timer2');
    await api('/api/message/toggle?target=timer2');
    await capture(BASE + '/', 'screenshot_GUI_1.png', 1600, 1400, 'setMonitorWhich("timer2")');
    await api('/api/message/hide');
    await api('/api/timer2/pause');

    // --- 2. GUI agenda active + message live + semaforo ---
    console.log('step 2');
    await api('/api/reset?sec=92');
    console.log('step 2b');
    await api('/api/indicator?type=semaforo&action=on');
    console.log('step 2c');
    await api('/api/message/trigger?index=2');
    console.log('step 2d');
    await api('/api/agenda/start?index=1');
    console.log('step 2e');
    await capture(BASE + '/', 'screenshot_GUI_2.png', 1600, 1400, 'setMonitorWhich("main")');

    // --- 3. Settings column (always open on the right) ---
    console.log('step 3');
    await api('/api/message/hide');
    await api('/api/agenda/stop');
    await api('/api/mode?set=countdown');
    await capture(BASE + '/', 'screenshot_settings.png', 1600, 1400, 'revealSettingsField(document.getElementById("set-timer2-bg-mode"))');

    // --- 4. Presenter countdown (green) ---
    console.log('step 4');
    await api('/api/reset?sec=300');
    await api('/api/mode?set=countdown');
    await capture(BASE + '/presenter.html', 'screenshot_presenter.png', 1280, 720);

    // --- 4b. External sync presenter (view=sync, OSC remaining 600s) ---
    console.log('step 4b');    await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncProvider: 'osc', syncOscPort: 9321, syncOscAddress: '/sync/position', syncOscMode: 'seconds', syncDuration: 600 }),
    });
    await wait(1000);
    const dgram = require('dgram');
    const buf = Buffer.alloc(1024);
    const addr = Buffer.from('/sync/position', 'utf8');
    addr.copy(buf, 0);
    buf.writeInt32BE(0, addr.length);
    const typeIdx = Math.ceil((addr.length + 1) / 4) * 4;
    buf.write(',f', typeIdx, 'utf8');
    const valIdx = Math.ceil((typeIdx + 3) / 4) * 4;
    buf.writeFloatBE(600, valIdx);
    const sock = dgram.createSocket('udp4');
    sock.send(buf.subarray(0, valIdx + 4), 9321, '127.0.0.1', () => sock.close());
    await wait(1000);
    await capture(BASE + '/presenter.html?view=sync', 'screenshot_sync_presenter.png', 1280, 720);

    // --- 4c. Second timer presenter (view=timer2, independent display) ---
    console.log('step 4c');
    await api('/api/timer2/reset?sec=600');
    await api('/api/message/set?text=' + encodeURIComponent('Please silence your phones') + '&target=timer2');
    await api('/api/message/toggle?target=timer2');
    await capture(BASE + '/presenter.html?view=timer2', 'screenshot_timer2_presenter.png', 1280, 720);
    await api('/api/message/hide?target=timer2');
    await api('/api/timer2/mode?set=logo');
    await capture(BASE + '/presenter.html?view=timer2', 'screenshot_timer2_logo.png', 1280, 720);
    await api('/api/timer2/mode?set=countdown');

    // --- 5. Presenter warning + semaforo + message ---
    console.log('step 5');
    await api('/api/reset?sec=90');
    await api('/api/indicator?type=semaforo&action=on');
    await api('/api/message/trigger?index=2');
    await capture(BASE + '/presenter.html', 'screenshot_External_Monitor_Smaforo.png', 1280, 720);

    // --- 6. Presenter countdown paused (clean) ---
    console.log('step 6');
    await api('/api/message/hide');
    await api('/api/indicator?type=semaforo&action=off');
    await api('/api/reset?sec=120');
    await capture(BASE + '/presenter.html', 'screenshot_presenter_clean.png', 1280, 720);

    // --- 7. Remote page (mobile size) ---
    console.log('step 7');
    await api('/api/mode?set=countdown');
    await api('/api/reset?sec=90');
    await capture(BASE + '/remote.html', 'screenshot_remote.png', 480, 820);

    console.log('done');
    app.exit(0);
});
