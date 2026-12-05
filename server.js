const express = require('express');
const http = require('http');
const https = require('https');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const dgram = require('dgram');
const net = require('net');
const os = require('os');
const { validateSettingsPatch, migrateSavedSettings } = require('./lib/settings-schema');

const app = express();
app.use(express.json({ limit: '50mb' }));

const server = http.createServer(app);
let httpsServer = null;
const io = new Server(server);

const appVersion = (() => {
    try { return require('./package.json').version; }
    catch (e) { return '1.2.0'; }
})();

// --- PERSISTENCE ---
let messagesFile = '';
let logoFile = '';
let logo2File = '';
let settingsFile = '';
let audioEndFile = '';
let audioWarningFile = '';
let audioDangerFile = '';
let dataDir = __dirname;

// Quick messages: { text, target } where target is the timer(s) the message goes to when it is
// triggered without saying otherwise. Files and profiles from before phase 6 hold plain strings,
// those go to the main timer.
const MESSAGE_TARGETS = ['main', 'timer2', 'both'];
const MAX_QUICK_MESSAGES = 5;
let quickMessages = ['Wrap Up Now', 'Q&A Starting', '5 Minutes Left', 'Speak Up'].map((text) => ({ text, target: 'main' }));

function validMessageTarget(t) {
    return typeof t === 'string' && MESSAGE_TARGETS.includes(t);
}
// list of strings or { text, target } in any mix -> clean [{ text, target }]; texts that are not
// strings are dropped, a missing or unknown target becomes 'main'
function normalizeQuickMessages(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    list.forEach((m) => {
        if (typeof m === 'string') out.push({ text: m, target: 'main' });
        else if (m && typeof m === 'object' && typeof m.text === 'string') {
            out.push({ text: m.text, target: validMessageTarget(m.target) ? m.target : 'main' });
        }
    });
    return out;
}
function quickMessageTexts() { return quickMessages.map((m) => m.text); }
function emitMessages() {
    io.emit('messagesUpdate', quickMessageTexts());
    io.emit('messagesFull', quickMessages);
}
// one logo per timer, kept as data URLs; the state only carries a version number per logo (0 = none)
// so the image does not travel in every update, and the pages fetch it from /api/logo/:timer
let logos = { main: '', timer2: '' };
let logoVersion = { main: 0, timer2: 0 };
// the logo version is time based and only grows, so a page that was left open across a server
// restart never meets a ?v= it has already cached for another image
let lastLogoVersion = 0;
function nextLogoVersion() {
    lastLogoVersion = Math.max(lastLogoVersion + 1, Date.now());
    return lastLogoVersion;
}
const LOGO_TIMERS = ['main', 'timer2'];
const IMAGE_DATA_URL = /^data:image\/[a-z0-9.+-]+;base64,/;

let settings = {
    fontFamily: "'Courier New', monospace",
    colorNormal: '#10b981',
    colorWarning: '#f59e0b',
    colorDanger: '#f97316',
    colorExpired: '#ef4444',
    bgColor: '#000000',
    showHours: true,
    showSeconds: true,
    warningThreshold: 120,
    dangerThreshold: 30,
    stopAtZero: true,
    audioEndEnabled: true,
    audioWarningEnabled: true,
    audioDangerEnabled: true,
    logoFit: 'contain',
    statusIndicator: 'none',
    barX: 10,
    barY: 88,
    barWidth: 80,
    barHeight: 14,
    semaforoX: 50,
    semaforoY: 88,
    semaforoSize: 46,
    timerX: 50,
    timerY: 46,
    timerSize: 22,
    bgMode: 'color',
    captionFont: "'Anton', sans-serif",
    showClock: false,
    colorTheme: 'default',
    autoOpenPresenter: false,
    presenterDisplayId: null,
    presenterWindowX: null,
    presenterWindowY: null,
    presenterWindowW: null,
    presenterWindowH: null,
    flashTimes: 3,
    visualPresets: [null, null, null, null],
    clockX: 96,
    clockY: 4,
    syncProvider: 'none',
    syncHost: '',
    syncPixeraHost: '',
    syncPort: 8080,
    syncTarget: '1',
    syncFollow: false,
    syncHttpUrl: '',
    syncHttpPath: 'position',
    syncHttpDuration: 60,
    syncDuration: 60,
    syncOscPort: 9001,
    syncOscAddress: '/sync/position',
    syncOscMode: 'position',
    syncPixeraPort: 4023,
    syncPixeraTimeline: 'Timeline 1',
    syncPixeraFraming: 'delimiter',
    timer2ShowSeconds: true,
    timer2ShowHours: true,
    timer2ColorNormal: '#10b981',
    timer2ColorWarning: '#f59e0b',
    timer2ColorDanger: '#f97316',
    timer2ColorExpired: '#ef4444',
    timer2BgColor: '#000000',
    timer2X: 50,
    timer2Y: 50,
    timer2Size: 22,
    timer2FontFamily: "'Courier New', monospace",
    timer2CaptionFont: "'Anton', sans-serif",
    timer2BgMode: 'color',
    timer2LogoFit: 'contain',
    timer2StatusIndicator: 'none',
    timer2BarX: 50,
    timer2BarY: 88,
    timer2BarWidth: 80,
    timer2BarHeight: 14,
    timer2SemaforoX: 50,
    timer2SemaforoY: 88,
    timer2SemaforoSize: 46,
    timer2ShowClock: false,
    timer2ClockX: 96,
    timer2ClockY: 4,
    mainTimerName: '',
    timer2Name: '',
    mainTimerEnabled: true,
    timer2Enabled: true,
    syncEnabled: true,
    apiPin: '',
    language: 'en',
    webhookUrl: '',
    oscEnabled: false,
    oscHost: '',
    oscPort: 9000,
    oscPath: '/stp',
    httpsEnabled: false,
    defaultPresets: [
        { label: '00:00', seconds: 0 },
        { label: '1m', seconds: 60 },
        { label: '5m', seconds: 300 },
        { label: '10m', seconds: 600 },
        { label: '15m', seconds: 900 },
        { label: '30m', seconds: 1800 },
        { label: '60m', seconds: 3600 },
        { label: '2h', seconds: 7200 }
    ],
    customPresets: []
};

let audioEnd = '';
let audioWarning = '';
let audioDanger = '';

function logoPath(timer) {
    return timer === 'timer2' ? logo2File : logoFile;
}

// Keeps the logo of one timer in memory and on disk; an empty image removes it.
// Every change gets a new version so a page knows when to fetch the image again.
function setLogo(timer, image) {
    logos[timer] = image || '';
    logoVersion[timer] = logos[timer] ? nextLogoVersion() : 0;
    const file = logoPath(timer);
    if (!file) return;
    if (logos[timer]) fs.writeFileSync(file, JSON.stringify({ image: logos[timer] }));
    else if (fs.existsSync(file)) fs.unlinkSync(file);
}

// the prefix is checked on the first characters only (the payload can be 25 MB), then the payload
// has to decode to at least one byte
function isImageDataUrl(value) {
    if (typeof value !== 'string') return false;
    const m = IMAGE_DATA_URL.exec(value.slice(0, 100));
    if (!m) return false;
    const payload = value.slice(m[0].length);
    return payload.length > 0 && Buffer.from(payload, 'base64').length > 0;
}

// ?timer= is main when it is absent; anything else than a known timer is refused (null)
function logoTimerFrom(req) {
    const t = req.query.timer;
    if (t === undefined) return 'main';
    return LOGO_TIMERS.includes(t) ? t : null;
}

function initPersistence() {
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }
    messagesFile = path.join(dataDir, 'messages.json');
    logoFile = path.join(dataDir, 'logo.json');
    logo2File = path.join(dataDir, 'logo2.json');
    settingsFile = path.join(dataDir, 'settings.json');
    audioEndFile = path.join(dataDir, 'audio_end.json');
    audioWarningFile = path.join(dataDir, 'audio_warning.json');
    audioDangerFile = path.join(dataDir, 'audio_danger.json');
    sessionLogFile = path.join(dataDir, 'session_log.json');

    // Messages
    try {
        if (fs.existsSync(messagesFile)) {
            const parsed = JSON.parse(fs.readFileSync(messagesFile, 'utf8'));
            if (Array.isArray(parsed)) quickMessages = normalizeQuickMessages(parsed);
        } else {
            fs.writeFileSync(messagesFile, JSON.stringify(quickMessages));
        }
    } catch (e) { console.error('Could not load messages.json', e); }

    // Logos (logo.json is the main logo, as it was in v3)
    LOGO_TIMERS.forEach((t) => {
        try {
            const file = logoPath(t);
            if (fs.existsSync(file)) {
                const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
                if (parsed && typeof parsed.image === 'string' && parsed.image) logos[t] = parsed.image;
            }
        } catch (e) { console.error('Could not load ' + path.basename(logoPath(t)), e); }
        logoVersion[t] = logos[t] ? nextLogoVersion() : 0;
    });

    // Settings
    try {
        if (fs.existsSync(settingsFile)) {
            const saved = migrateSavedSettings(JSON.parse(fs.readFileSync(settingsFile, 'utf8')));
            settings = { ...settings, ...saved };
        }
    } catch (e) { console.error('Could not load settings.json', e); }

    // Audio
    try {
        if (fs.existsSync(audioEndFile)) {
            const data = JSON.parse(fs.readFileSync(audioEndFile, 'utf8'));
            if (data && data.audio) audioEnd = data.audio;
        }
    } catch (e) { console.error('Could not load audio_end.json', e); }
    try {
        if (fs.existsSync(audioWarningFile)) {
            const data = JSON.parse(fs.readFileSync(audioWarningFile, 'utf8'));
            if (data && data.audio) audioWarning = data.audio;
        }
    } catch (e) { console.error('Could not load audio_warning.json', e); }
    try {
        if (fs.existsSync(audioDangerFile)) {
            const data = JSON.parse(fs.readFileSync(audioDangerFile, 'utf8'));
            if (data && data.audio) audioDanger = data.audio;
        }
    } catch (e) { console.error('Could not load audio_danger.json', e); }

    // Session log
    try {
        if (fs.existsSync(sessionLogFile)) {
            const parsed = JSON.parse(fs.readFileSync(sessionLogFile, 'utf8'));
            if (Array.isArray(parsed)) sessionLog = parsed;
        }
    } catch (e) { console.error('Could not load session log', e); }
}

function saveMessages() {
    if (!messagesFile) return;
    try { fs.writeFileSync(messagesFile, JSON.stringify(quickMessages)); }
    catch (e) { console.error('Could not save messages.json', e); }
}

function saveSettings() {
    if (!settingsFile) return;
    try { fs.writeFileSync(settingsFile, JSON.stringify(settings)); }
    catch (e) { console.error('Could not save settings.json', e); }
}

function saveAudioEnd() {
    if (!audioEndFile) return;
    try { fs.writeFileSync(audioEndFile, JSON.stringify({ audio: audioEnd })); }
    catch (e) { console.error('Could not save audio_end.json', e); }
}

function saveAudioWarning() {
    if (!audioWarningFile) return;
    try { fs.writeFileSync(audioWarningFile, JSON.stringify({ audio: audioWarning })); }
    catch (e) { console.error('Could not save audio_warning.json', e); }
}

function saveAudioDanger() {
    if (!audioDangerFile) return;
    try { fs.writeFileSync(audioDangerFile, JSON.stringify({ audio: audioDanger })); }
    catch (e) { console.error('Could not save audio_danger.json', e); }
}

function init(config) {
    if (config && config.dataDir) {
        dataDir = config.dataDir;
    }
    initPersistence();
}

// --- APP STATE ---
let state = {
    timeLeft: 600,
    initialTime: 600,
    countupTime: 0,
    isRunning: false,
    message: '',
    showMessage: false,
    mode: 'countdown',
    logo: logoVersion,
    alertLevel: 'normal',
    activeTime: 600,
    version: appVersion,
    settings: settings,
    agendaActive: false,
    agendaIndex: -1,
    agendaName: '',
    agendaTimeLeft: 0,
    agendaTotal: 0,
    agendaEndTime: null,
    agendaAutoNext: true,
    flashOn: false,
    syncTimer: {
        timeLeft: 0,
        initialTime: 0,
        isRunning: false,
        following: false,
        connected: false,
        sourceLabel: 'SYNC'
    },
    timer2: {
        mode: 'countdown',
        timeLeft: 600,
        initialTime: 600,
        countupTime: 0,
        isRunning: false,
        alertLevel: 'normal',
        message: '',
        showMessage: false
    }
};

let lastAlertLevel = 'normal';

// --- SESSION LOG ---
let sessionLog = [];
let sessionLogFile = '';

function logEvent(type, label) {
    const entry = { time: new Date().toISOString(), type, label: label || '' };
    sessionLog.push(entry);
    if (sessionLog.length > 5000) sessionLog.shift();
    if (sessionLogFile) {
        try { fs.writeFileSync(sessionLogFile, JSON.stringify(sessionLog)); }
        catch (e) { console.error('Could not save session log', e); }
    }
    io.emit('sessionLogUpdate', entry);
    sendWebhook(type, label);
}

// --- WEBHOOKS (HTTP callbacks) ---
function sendWebhook(event, label) {
    const url = settings.webhookUrl;
    if (!url) return;
    const payload = { app: 'smart-timer-pro', event, label, time: new Date().toISOString() };
    fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000),
    }).catch(() => {});
}

// --- OSC OUTPUT ---
let oscSocket = null;

function encodeOSC(address, args) {
    const parts = [Buffer.from(address), Buffer.from(',' + args.map((a) => (typeof a === 'number' ? 'i' : 's')).join(''))];
    for (const a of args) {
        if (typeof a === 'number') {
            const b = Buffer.alloc(4);
            b.writeInt32BE(a);
            parts.push(b);
        } else {
            parts.push(Buffer.from(String(a)));
        }
    }
    const total = parts.reduce((sum, p) => sum + Math.ceil(p.length / 4) * 4, 0);
    const out = Buffer.alloc(total);
    let off = 0;
    for (const p of parts) {
        p.copy(out, off);
        off += Math.ceil(p.length / 4) * 4;
    }
    return out;
}

function sendOSC(event, seconds) {
    if (!settings.oscEnabled || !settings.oscHost) return;
    try {
        if (!oscSocket) oscSocket = dgram.createSocket('udp4');
        const msg = encodeOSC(`${settings.oscPath || '/stp'}/${event}`, [typeof seconds === 'number' ? seconds : 0]);
        oscSocket.send(msg, settings.oscPort || 9000, settings.oscHost);
    } catch (e) { console.error('OSC send failed', e); }
}

// --- UNDO ---
let undoSnapshot = null;

function captureUndo() {
    undoSnapshot = {
        timeLeft: state.timeLeft,
        countupTime: state.countupTime,
        isRunning: state.isRunning,
        mode: state.mode,
        initialTime: state.initialTime,
        message: state.message,
        showMessage: state.showMessage,
        agendaActive: state.agendaActive,
        agendaIndex: state.agendaIndex,
        agendaName: state.agendaName,
        agendaTimeLeft: state.agendaTimeLeft,
        agendaTotal: state.agendaTotal
    };
}

function restoreUndo() {
    if (!undoSnapshot) return false;
    Object.assign(state, undoSnapshot);
    state.isRunning = false;
    countdownEndTime = null;
    countupStartTime = null;
    state.agendaEndTime = null;
    undoSnapshot = null;
    broadcast();
    return true;
}

// --- EXTERNAL SYNC ENGINE ---
let syncLastGood = 0;
let syncCountdownEnd = null;
let syncOscSocket = null;
let syncOscBoundPort = null;

function setSyncConnected(ok) {
    if (state.syncTimer.connected === ok) return;
    state.syncTimer.connected = ok;
    if (!ok && state.syncTimer.following) {
        state.syncTimer.isRunning = false;
    }
    broadcast();
}

function applySyncRemaining(seconds, label) {
    const sec = Math.max(0, seconds);
    state.syncTimer.timeLeft = sec;
    if (sec > 0.01 && state.syncTimer.initialTime <= 0) {
        state.syncTimer.initialTime = sec;
    }
    if (state.syncTimer.following) {
        state.syncTimer.isRunning = sec > 0.01;
        syncCountdownEnd = null;
    }
    if (label) state.syncTimer.sourceLabel = label;
    syncLastGood = Date.now();
    if (!state.syncTimer.connected) setSyncConnected(true);
    else broadcast();
}

function getDot(obj, path) {
    return String(path).split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
}

async function pollResolume() {
    const host = settings.syncHost;
    if (!host) return;
    const port = settings.syncPort || 8080;
    const base = `http://${host}:${port}/api/v1`;
    const timeout = AbortSignal.timeout(2000);
    try {
        let position = null;
        let duration = null;
        let label = 'RESOLUME';

        if (settings.syncTarget === 'selected') {
            const comp = await (await fetch(`${base}/composition`, { signal: timeout })).json();
            const cols = (comp && comp.columns) || [];
            const sel = cols.find((c) => c.selected === true) || cols[0];
            if (sel) {
                label = 'RESOLUME · ' + ((sel.name && sel.name.value) || 'CLIP');
                if (sel.transport && sel.transport.position !== undefined) {
                    position = sel.transport.position;
                    duration = sel.duration;
                }
                if (sel.clips && Array.isArray(sel.clips)) {
                    const sc = sel.clips.find((c) => c.selected === true) || sel.clips[0];
                    if (sc) {
                        label = 'RESOLUME · ' + ((sc.name && sc.name.value) || 'CLIP');
                        if (sc.transport && sc.transport.position !== undefined) position = sc.transport.position;
                        if (sc.duration !== undefined) duration = sc.duration;
                        if (sc.video && sc.video.duration !== undefined) duration = sc.video.duration;
                    }
                }
            }
        } else {
            const idx = parseInt(settings.syncTarget) || 1;
            const t = await (await fetch(`${base}/composition/columns/${idx}/transport`, { signal: timeout })).json();
            position = t && (t.position !== undefined ? t.position : (Array.isArray(t) && t[0] ? t[0].position : undefined));
            try {
                const col = await (await fetch(`${base}/composition/columns/${idx}`, { signal: timeout })).json();
                if (col && col.duration !== undefined) duration = col.duration;
                if (col && col.name && col.name.value) label = 'RESOLUME · COL ' + col.name.value;
            } catch (e) { /* duration optional */ }
        }

        if (position === null || position === undefined) return;
        if (typeof position === 'string') position = parseFloat(position);
        if (isNaN(position)) return;
        if (!(duration > 0)) duration = settings.syncDuration || 60;
        applySyncRemaining(duration * (1 - Math.min(1, Math.max(0, position))), label);
    } catch (e) {
        // connection failure handled by the timeout logic
    }
}

async function pollHttpGeneric() {
    const url = settings.syncHttpUrl;
    if (!url) return;
    try {
        const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
        const data = await res.json();
        let value = getDot(data, settings.syncHttpPath || 'position');
        if (value === undefined && Array.isArray(data)) value = data[0];
        if (value === undefined || value === null) return;
        value = parseFloat(value);
        if (isNaN(value)) return;
        let seconds;
        if (value >= 0 && value <= 1) {
            seconds = (1 - value) * (settings.syncHttpDuration || 60);
        } else {
            seconds = value;
        }
        applySyncRemaining(seconds, (settings.syncProvider || 'http').toUpperCase());
    } catch (e) { /* handled by timeout */ }
}

// --- PIXERA (JSON-RPC 2.0 over TCP, Pixera acts as TCP server) ---
// Framing: 'delimiter' = JSON + "0xPX" terminator (Pixera JSON/TCP(dl)),
//          'header'    = 'pxr1' + 4-byte little-endian size + JSON (Pixera JSON/TCP).

function framePixeraRequest(payload) {
    if (settings.syncPixeraFraming === 'header') {
        const json = Buffer.from(JSON.stringify(payload), 'utf8');
        const buf = Buffer.alloc(4 + 4 + json.length);
        buf.write('pxr1', 0, 'ascii');
        buf.writeUInt32LE(json.length, 4);
        json.copy(buf, 8);
        return buf;
    }
    return Buffer.from(JSON.stringify(payload) + '0xPX', 'utf8');
}

function parsePixeraResponses(buf) {
    const out = [];
    if (settings.syncPixeraFraming === 'header') {
        let off = 0;
        while (buf.length - off >= 8) {
            const idx = buf.indexOf('pxr1', off, 'ascii');
            if (idx < 0) break;
            if (buf.length - idx < 8) break;
            const size = buf.readUInt32LE(idx + 4);
            if (buf.length - idx - 8 < size) break;
            try {
                out.push(JSON.parse(buf.toString('utf8', idx + 8, idx + 8 + size)));
            } catch (e) { /* skip malformed */ }
            off = idx + 8 + size;
        }
    } else {
        const text = buf.toString('utf8');
        const parts = text.split('0xPX');
        for (const p of parts) {
            const t = p.trim();
            if (!t) continue;
            try { out.push(JSON.parse(t)); } catch (e) { /* skip malformed */ }
        }
    }
    return out;
}

function pixeraRpc(cmd, params, cfg = settings) {
    return new Promise((resolve, reject) => {
        const host = cfg.syncPixeraHost;
        const port = cfg.syncPixeraPort || 4023;
        if (!host) return reject(new Error('no host'));
        const socket = net.connect({ host, port });
        let settled = false;
        socket.setTimeout(2000, () => { if (!settled) { settled = true; socket.destroy(); reject(new Error('timeout')); } });
        const chunks = [];
        socket.on('connect', () => {
            socket.write(framePixeraRequest({ jsonrpc: '2.0', id: 1, method: cmd, params }));
        });
        socket.on('data', (d) => {
            chunks.push(d);
            if (settled) return;
            let responses = [];
            try { responses = parsePixeraResponses(Buffer.concat(chunks)); } catch (e) { return; }
            if (responses.length > 0) {
                settled = true;
                socket.destroy();
                resolve(responses);
            }
        });
        socket.on('error', () => { if (!settled) { settled = true; socket.destroy(); reject(new Error('conn')); } });
        socket.on('close', () => {
            if (!settled) {
                settled = true;
                try { resolve(parsePixeraResponses(Buffer.concat(chunks))); } catch (e) { reject(e); }
            }
        });
    });
}

async function pollPixera() {
    const name = settings.syncPixeraTimeline || 'Timeline 1';
    try {
        const res = await pixeraRpc('Pixera.Compound.getCurrentCountdownOfTimeline', { name });
        const countdownRes = Array.isArray(res) ? res.find((r) => r && r.result !== undefined) : res;
        if (!countdownRes || typeof countdownRes.result !== 'number') return;
        let fps = 30;
        try {
            const res2 = await pixeraRpc('Pixera.Compound.getFpsOfTimeline', { name });
            const fpsRes = Array.isArray(res2) ? res2.find((r) => r && r.result !== undefined) : res2;
            if (fpsRes && typeof fpsRes.result === 'number' && fpsRes.result > 0) fps = fpsRes.result;
        } catch (e) { /* fps optional */ }
        const seconds = Math.max(0, countdownRes.result / fps);
        applySyncRemaining(seconds, 'PIXERA · ' + name);
    } catch (e) { /* handled by timeout */ }
}

function ensureOscListener() {
    if (syncOscSocket) return;
    const sock = dgram.createSocket('udp4');
    syncOscSocket = sock;
    syncOscBoundPort = settings.syncOscPort || 9001;
    sock.on('message', (msg) => {
        try {
            // minimal OSC parser: address string + float arg
            if (msg.length < 8) return;
            const addrEnd = msg.indexOf(0);
            if (addrEnd < 0) return;
            const address = msg.toString('utf8', 0, addrEnd);
            const typeTagIdx = addrEnd + 4 - (addrEnd % 4);
            let off = typeTagIdx;
            const tags = msg.toString('utf8', typeTagIdx, msg.indexOf(0, typeTagIdx));
            let value = null;
            if (tags.indexOf(',f') === 0 || tags.indexOf(',i') === 0) {
                off = Math.ceil((msg.indexOf(0, typeTagIdx) + 1) / 4) * 4;
                if (tags.indexOf(',f') === 0) {
                    value = msg.readFloatBE(off);
                } else {
                    value = msg.readInt32BE(off);
                }
            }
            if (value === null) return;
            const expected = settings.syncOscAddress || '/sync/position';
            if (address !== expected) return;
            let seconds;
            if (settings.syncOscMode === 'seconds') {
                seconds = value;
            } else {
                seconds = (1 - Math.min(1, Math.max(0, value))) * (settings.syncDuration || 60);
            }
            applySyncRemaining(seconds, 'OSC');
        } catch (e) { /* ignore malformed */ }
    });
    // a port that is taken (or any other socket error) leaves no receiver; the 500 ms cycle tries again
    sock.on('error', () => {
        try { sock.close(); } catch (e) {}
        if (syncOscSocket === sock) {
            syncOscSocket = null;
            syncOscBoundPort = null;
        }
    });
    try {
        sock.bind(syncOscBoundPort);
    } catch (e) {
        try { sock.close(); } catch (e2) {}
        if (syncOscSocket === sock) {
            syncOscSocket = null;
            syncOscBoundPort = null;
        }
    }
}

function stopOscListener() {
    if (syncOscSocket) {
        try { syncOscSocket.close(); } catch (e) {}
        syncOscSocket = null;
        syncOscBoundPort = null;
    }
}

// the receiver listens on the port that was applied: after the port changes it is closed and the
// 500 ms cycle opens it again on the new one
function rebindOscIfPortChanged() {
    if (syncOscSocket && syncOscBoundPort !== (settings.syncOscPort || 9001)) stopOscListener();
}

// is a UDP port free? (opens it and closes it again; the active receiver is not touched)
function probeUdpPort(port) {
    return new Promise((resolve) => {
        const probe = dgram.createSocket('udp4');
        let done = false;
        const finish = (free) => {
            if (done) return;
            done = true;
            try { probe.close(); } catch (e) {}
            resolve(free);
        };
        probe.on('error', () => finish(false));
        probe.on('listening', () => finish(true));
        try { probe.bind(port); } catch (e) { finish(false); }
    });
}



setInterval(async () => {
    const p = settings.syncProvider;
    if (p === 'resolume') {
        await pollResolume();
    } else if (p === 'http') {
        await pollHttpGeneric();
    } else if (p === 'pixera') {
        await pollPixera();
    } else if (p === 'osc') {
        ensureOscListener();
    }
    if (p !== 'osc') stopOscListener();

    if (p !== 'none' && Date.now() - syncLastGood > 4000) {
        setSyncConnected(false);
    }
}, 500);

// --- CROSS-SITE REQUEST PROTECTION ---
// Blocks browser requests coming from foreign origins (CSRF) while
// allowing same-origin UI, Companion polling and LAN tools (no Origin header).
app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
        const originHost = origin.split('://')[1] || '';
        const hostHeader = req.headers.host || '';
        if (originHost !== hostHeader) {
            return res.status(403).send('Forbidden');
        }
    }
    next();
});

// --- PIN PROTECTION (on by default once a PIN is configured) ---
// When a PIN is configured (Settings > Security), every /api endpoint asks for it except the
// read-only ones listed here, so displays and monitoring keep working. A route that is added
// later and not listed is protected until someone decides it is safe to open.
// Paths are relative to the '/api' mount, lower case, without a trailing slash.
// GET /settings is read-only as well; POST /settings stays protected (see below).
const READ_ONLY_API = [
    '/state',
    '/sync/state',
    '/messages',
    '/messages/full',
    '/presets',
    '/presets/default',
    '/agenda',
    '/audio',
    '/companion',
    '/log',
    '/log/export',
    '/profile/export',
    '/network',
    '/settings',
    // the logos are shown with <img>, which cannot send a PIN; only the GET that returns the
    // image is open, uploading and clearing stay protected
    '/logo/main',
    '/logo/timer2'
];

app.use('/api', (req, res, next) => {
    const pin = settings.apiPin;
    if (!pin) return next();
    // Express matches a route without regard to case or a trailing slash, so the check has to
    // compare the path the same way or /api/Settings/ would skip the PIN
    const reqPath = req.path.toLowerCase().replace(/\/+$/, '') || '/';
    const readsOnly = req.method === 'GET' || req.method === 'HEAD';
    if (readsOnly && READ_ONLY_API.includes(reqPath)) return next();

    const provided = req.query.pin || req.headers['x-pin'] || '';
    if (provided !== pin) {
        return res.status(401).send('Invalid PIN');
    }
    next();
});

// Strip the PIN from any settings object that leaves the server
function publicSettings() {
    const out = { ...settings, apiPin: undefined, apiPinEnabled: !!settings.apiPin };
    return out;
}

// --- TICK ENGINE (drift-free, based on wall clock) ---
let countdownEndTime = null;
let countupStartTime = null;

setInterval(() => {
    if (!state.isRunning) return;
    const now = Date.now();

    if (state.mode === 'countdown' ) {
        if (countdownEndTime === null) {
            countdownEndTime = now + state.timeLeft * 1000;
        }
        const newTime = Math.round((countdownEndTime - now) / 1000);
        if (newTime !== state.timeLeft) {
            state.timeLeft = newTime;
            if (settings.stopAtZero && state.timeLeft <= 0) {
                state.timeLeft = 0;
                state.isRunning = false;
                countdownEndTime = null;
            }
            broadcast();
        }
    } else if (state.mode === 'countup') {
        if (countupStartTime === null) {
            countupStartTime = now - state.countupTime * 1000;
        }
        const newTime = Math.floor((now - countupStartTime) / 1000);
        if (newTime !== state.countupTime) {
            state.countupTime = newTime;
            broadcast();
        }
    } else if (state.mode === 'agenda' && state.agendaActive) {
        if (state.agendaEndTime === null) {
            state.agendaEndTime = now + state.agendaTimeLeft * 1000;
        }
        const newTime = Math.round((state.agendaEndTime - now) / 1000);
        if (newTime !== state.agendaTimeLeft) {
            state.agendaTimeLeft = newTime;
            if (state.agendaTimeLeft <= 0) {
                if (state.agendaAutoNext) {
                    advanceAgenda();
                } else {
                    state.agendaTimeLeft = 0;
                    state.isRunning = false;
                }
            }
            broadcast();
        }
    }

    // External sync timer: local countdown when not following the source.
    // Keeps sub-second precision so the display can show HH:MM:SS:MS.
    if (state.syncTimer.isRunning && !state.syncTimer.following) {
        if (syncCountdownEnd === null) {
            syncCountdownEnd = now + state.syncTimer.timeLeft * 1000;
        }
        const nt = Math.round(syncCountdownEnd - now) / 1000;
        if (Math.abs(nt - state.syncTimer.timeLeft) >= 0.005) {
            state.syncTimer.timeLeft = Math.max(0, nt);
            if (state.syncTimer.timeLeft <= 0) {
                state.syncTimer.isRunning = false;
                syncCountdownEnd = null;
            }
            broadcast();
        }
    }
}, 200);

// --- SECOND TIMER TICK (drift-free) ---
let timer2CountdownEnd = null;
let timer2CountupStart = null;

function computeTimer2Alert() {
    if (state.timer2.mode === 'countdown' && state.timer2.isRunning) {
        if (state.timer2.timeLeft <= 0) return 'expired';
        if (state.timer2.timeLeft <= settings.dangerThreshold) return 'danger';
        if (state.timer2.timeLeft <= settings.warningThreshold) return 'warning';
    }
    if (state.timer2.mode === 'countdown' && !state.timer2.isRunning && state.timer2.timeLeft <= 0) return 'expired';
    return 'normal';
}

setInterval(() => {
    const t = state.timer2;
    if (!t.isRunning) return;
    const now = Date.now();
    let changed = false;

    if (t.mode === 'countdown') {
        if (timer2CountdownEnd === null) timer2CountdownEnd = now + t.timeLeft * 1000;
        const nt = Math.round((timer2CountdownEnd - now) / 1000);
        if (nt !== t.timeLeft) {
            t.timeLeft = nt;
            changed = true;
            if (settings.stopAtZero && t.timeLeft <= 0) {
                t.timeLeft = 0;
                t.isRunning = false;
                timer2CountdownEnd = null;
            }
        }
    } else if (t.mode === 'countup') {
        if (timer2CountupStart === null) timer2CountupStart = now - t.countupTime * 1000;
        const nt = Math.floor((now - timer2CountupStart) / 1000);
        if (nt !== t.countupTime) {
            t.countupTime = nt;
            changed = true;
        }
    }

    if (changed) {
        t.alertLevel = computeTimer2Alert();
        broadcast();
    }
}, 200);

function computeAlertLevel() {
    if ((state.mode === 'countdown' ) && state.isRunning) {
        if (state.timeLeft <= 0) return 'expired';
        if (state.timeLeft <= settings.dangerThreshold) return 'danger';
        if (state.timeLeft <= settings.warningThreshold) return 'warning';
    }
    if ((state.mode === 'countdown' ) && !state.isRunning && state.timeLeft <= 0) return 'expired';
    return 'normal';
}

function broadcast() {
    const prevAlert = state.alertLevel;
    state.alertLevel = computeAlertLevel();
    state.settings = publicSettings();
    state.activeTime = state.mode === 'countup' ? state.countupTime : state.timeLeft;

    // Audio triggers + OSC
    if (state.isRunning && (state.mode === 'countdown' )) {
        if (state.alertLevel === 'expired' && prevAlert !== 'expired') {
            io.emit('audioTrigger', { type: 'end' });
            sendOSC('end', 0);
        } else if (state.alertLevel === 'danger' && prevAlert === 'warning') {
            io.emit('audioTrigger', { type: 'danger' });
            sendOSC('danger', state.timeLeft);
        } else if (state.alertLevel === 'warning' && prevAlert === 'normal') {
            io.emit('audioTrigger', { type: 'warning' });
            sendOSC('warning', state.timeLeft);
        }
    }

    io.emit('stateUpdate', state);
}

// --- API ENDPOINTS ---
app.get('/api/state', (req, res) => res.json(state));

app.get('/api/start', (req, res) => {
    const now = Date.now();
    if (state.mode === 'countdown' ) {
        countdownEndTime = now + state.timeLeft * 1000;
    } else if (state.mode === 'countup') {
        countupStartTime = now - state.countupTime * 1000;
    } else if (state.mode === 'agenda' && state.agendaActive) {
        state.agendaEndTime = now + state.agendaTimeLeft * 1000;
    }
    state.isRunning = true;
    logEvent('start', state.mode === 'agenda' && state.agendaActive ? state.agendaName : '');
    sendOSC('start', state.mode === 'countdown' ? state.timeLeft : 0);
    broadcast();
    res.send('Started');
});

app.get('/api/pause', (req, res) => {
    state.isRunning = false;
    logEvent('pause', '');
    sendOSC('pause', 0);
    broadcast();
    res.send('Paused');
});

app.get('/api/toggle_playback', (req, res) => {
    if (state.isRunning) {
        state.isRunning = false;
        logEvent('pause', '');
        sendOSC('pause', 0);
    } else {
        const now = Date.now();
        if (state.mode === 'countdown' ) {
            countdownEndTime = now + state.timeLeft * 1000;
        } else if (state.mode === 'countup') {
            countupStartTime = now - state.countupTime * 1000;
        } else if (state.mode === 'agenda' && state.agendaActive) {
            state.agendaEndTime = now + state.agendaTimeLeft * 1000;
        }
        state.isRunning = true;
        logEvent('start', state.mode === 'agenda' && state.agendaActive ? state.agendaName : '');
        sendOSC('start', state.mode === 'countdown' ? state.timeLeft : 0);
    }
    broadcast();
    res.send(state.isRunning ? 'Started' : 'Paused');
});

app.get('/api/reset', (req, res) => {
    captureUndo();
    let sec;
    if (req.query.sec !== undefined) {
        sec = parseInt(req.query.sec) || 0;
    } else if (state.mode === 'countup') {
        sec = 0;
    } else {
        sec = state.initialTime;
    }
    state.isRunning = false;
    countdownEndTime = null;
    countupStartTime = null;
    if (state.mode === 'countup') {
        state.countupTime = sec;
    } else {
        state.timeLeft = sec;
        state.initialTime = sec;
    }
    logEvent('reset', String(sec));
    sendOSC('reset', sec);
    broadcast();
    res.send('Reset');
});

app.get('/api/flash', (req, res) => {
    const on = req.query.state === 'on' || req.query.on === '1' || req.query.on === 'true';
    state.flashOn = on;
    broadcast();
    res.send(on ? 'Flash on' : 'Flash off');
});

// --- EXTERNAL SYNC TIMER API ---
app.get('/api/sync/state', (req, res) => {
    res.json({
        syncTimer: state.syncTimer,
        provider: settings.syncProvider,
        host: settings.syncHost,
        pixeraHost: settings.syncPixeraHost,
        port: settings.syncPort,
        target: settings.syncTarget,
        follow: settings.syncFollow,
        httpUrl: settings.syncHttpUrl,
        httpPath: settings.syncHttpPath,
        oscPort: settings.syncOscPort,
        oscAddress: settings.syncOscAddress,
        oscMode: settings.syncOscMode,
        pixeraPort: settings.syncPixeraPort,
        pixeraTimeline: settings.syncPixeraTimeline,
        pixeraFraming: settings.syncPixeraFraming,
        duration: settings.syncDuration
    });
});

// Live connection test for a sync provider (diagnostics). cfg is the settings to test: the applied
// ones for GET, the applied ones with the candidate values on top for POST. Nothing is saved and
// the active OSC receiver is never moved.
async function runSyncTest(cfg, applied) {
    const p = cfg.syncProvider || 'none';
    const t0 = Date.now();
    const ms = () => Date.now() - t0;
    try {
        if (p === 'resolume') {
            const host = cfg.syncHost;
            const port = cfg.syncPort || 8080;
            if (!host) return { ok: false, detail: 'Resolume: no IP configured' };
            const r = await fetch(`http://${host}:${port}/api/v1/composition`, { signal: AbortSignal.timeout(2500) });
            if (!r.ok) return { ok: false, detail: `Resolume responded with HTTP ${r.status} — check that the web server is enabled (port ${port})` };
            return { ok: true, detail: `Resolume reachable — web server OK on ${host}:${port} (${ms()}ms)` };
        }
        if (p === 'pixera') {
            if (!cfg.syncPixeraHost) return { ok: false, detail: 'Pixera: no IP configured' };
            const responses = await pixeraRpc('Pixera.Utility.getApiRevision', {}, cfg);
            const found = Array.isArray(responses) ? responses.find((x) => x && x.result !== undefined) : responses;
            if (found && found.result !== undefined) {
                return { ok: true, detail: `Pixera connected on ${cfg.syncPixeraHost}:${cfg.syncPixeraPort || 4023} — API revision ${found.result} (${ms()}ms)` };
            }
            return { ok: false, detail: 'Pixera: connected but no JSON-RPC answer — check the protocol/framing setting (JSON/TCP(dl) vs JSON/TCP)' };
        }
        if (p === 'http') {
            const url = cfg.syncHttpUrl;
            if (!url) return { ok: false, detail: 'HTTP: no URL configured' };
            const r = await fetch(url, { signal: AbortSignal.timeout(2500) });
            return { ok: r.ok, detail: `HTTP ${r.status} from ${url} (${ms()}ms)`, ms: ms() };
        }
        if (p === 'osc') {
            const port = cfg.syncOscPort || 9001;
            if (applied) ensureOscListener();
            const address = cfg.syncOscAddress || '/sync/position';
            if (syncOscSocket && syncOscBoundPort === port) {
                return { ok: true, detail: `OSC listener active on port ${port} — send a test message to ${address} from your media server and watch the timer` };
            }
            if (await probeUdpPort(port)) {
                return { ok: true, detail: `OSC port ${port} is free — after Apply the listener will use it; then send a test message to ${address}` };
            }
            return { ok: false, detail: `OSC port ${port} is already in use by another program — choose another port` };
        }
        return { ok: false, detail: 'No provider selected' };
    } catch (e) {
        return { ok: false, detail: `${p.toUpperCase()}: ${(e && e.message) || 'connection failed'} — check IP/port and firewall` };
    }
}

app.get('/api/sync/test', async (req, res) => {
    res.json(await runSyncTest(settings, true));
});

// Same test with values that are not applied yet. Body: optional sync* settings.
app.post('/api/sync/test', async (req, res) => {
    const body = req.body === undefined || req.body === null ? {} : req.body;
    const isObject = typeof body === 'object' && !Array.isArray(body);
    const errors = [];
    const candidates = {};
    if (isObject) {
        Object.keys(body).forEach((key) => {
            if (key.startsWith('sync')) candidates[key] = body[key];
            else errors.push('not a sync setting: ' + key);
        });
    }
    const checked = validateSettingsPatch(isObject ? candidates : body);
    errors.push(...checked.errors);
    if (errors.length) return res.status(400).json({ error: 'invalid_settings', details: errors });
    res.json(await runSyncTest({ ...settings, ...checked.value }, false));
});

app.get('/api/sync/start', (req, res) => {
    state.syncTimer.following = false;
    state.syncTimer.isRunning = true;
    syncCountdownEnd = Date.now() + state.syncTimer.timeLeft * 1000;
    broadcast();
    res.send('Sync timer started');
});

app.get('/api/sync/pause', (req, res) => {
    state.syncTimer.isRunning = false;
    syncCountdownEnd = null;
    broadcast();
    res.send('Sync timer paused');
});

app.get('/api/sync/reset', (req, res) => {
    state.syncTimer.isRunning = false;
    state.syncTimer.following = false;
    syncCountdownEnd = null;
    state.syncTimer.timeLeft = state.syncTimer.initialTime || 0;
    broadcast();
    res.send('Sync timer reset');
});

app.get('/api/sync/follow', (req, res) => {
    const m = String(req.query.mode || '').toLowerCase();
    let val;
    if (m === 'on') val = true;
    else if (m === 'off') val = false;
    else if (m === 'toggle') val = !state.syncTimer.following;
    else val = req.query.value === '1' || req.query.value === 'true';
    settings.syncFollow = val;
    state.syncTimer.following = val;
    if (val) {
        syncCountdownEnd = null;
        state.syncTimer.isRunning = state.syncTimer.timeLeft > 0.01;
    }
    saveSettings();
    state.settings = publicSettings();
    broadcast();
    io.emit('settingsUpdate', publicSettings());
    res.send('Follow ' + (val ? 'on' : 'off'));
});

app.get('/api/sync/now', (req, res) => {
    // capture the current remaining time once and run locally
    state.syncTimer.following = false;
    if (state.syncTimer.timeLeft > 0.01) {
        state.syncTimer.initialTime = state.syncTimer.timeLeft;
        state.syncTimer.isRunning = true;
        syncCountdownEnd = Date.now() + state.syncTimer.timeLeft * 1000;
    }
    broadcast();
    res.send('Synced now');
});

// --- SECOND TIMER API (independent timer for a second display output) ---
app.get('/api/timer2/start', (req, res) => {
    state.timer2.isRunning = true;
    timer2CountdownEnd = null;
    timer2CountupStart = null;
    logEvent('timer2_start', state.timer2.mode);
    broadcast();
    res.send('Second timer started');
});

app.get('/api/timer2/pause', (req, res) => {
    state.timer2.isRunning = false;
    timer2CountdownEnd = null;
    timer2CountupStart = null;
    broadcast();
    res.send('Second timer paused');
});

app.get('/api/timer2/reset', (req, res) => {
    state.timer2.isRunning = false;
    timer2CountdownEnd = null;
    timer2CountupStart = null;
    const sec = parseInt(req.query.sec);
    if (!isNaN(sec) && sec >= 0) {
        state.timer2.timeLeft = sec;
        state.timer2.initialTime = sec;
        state.timer2.countupTime = 0;
    } else {
        state.timer2.timeLeft = state.timer2.initialTime || 0;
        state.timer2.countupTime = 0;
    }
    broadcast();
    res.send('Second timer reset');
});

app.get('/api/timer2/add', (req, res) => {
    const sec = parseInt(req.query.sec) || 0;
    if (state.timer2.mode === 'countup') {
        state.timer2.countupTime += sec;
        if (state.timer2.isRunning) timer2CountupStart -= sec * 1000;
    } else {
        state.timer2.timeLeft += sec;
        if (state.timer2.timeLeft < 0) state.timer2.timeLeft = 0;
        if (state.timer2.isRunning) timer2CountdownEnd += sec * 1000;
    }
    broadcast();
    res.send('Second timer adjusted');
});

app.get('/api/timer2/mode', (req, res) => {
    const m = req.query.set;
    if (m !== 'countdown' && m !== 'countup' && m !== 'timeofday' && m !== 'logo') return res.status(400).send('Invalid mode');
    state.timer2.mode = m;
    state.timer2.isRunning = false;
    timer2CountdownEnd = null;
    timer2CountupStart = null;
    if (m === 'countdown') {
        state.timer2.timeLeft = state.timer2.initialTime || 0;
    } else if (m === 'countup') {
        state.timer2.countupTime = 0;
    }
    broadcast();
    res.send('Second timer mode set');
});

app.get('/api/add', (req, res) => {    captureUndo();
    const sec = parseInt(req.query.sec) || 0;
    if (state.mode === 'countup') {
        state.countupTime += sec;
        if (state.isRunning) countupStartTime -= sec * 1000;
    } else if (state.mode === 'countdown' ) {
        state.timeLeft += sec;
        if (state.isRunning) countdownEndTime += sec * 1000;
    } else if (state.mode === 'agenda' && state.agendaActive) {
        state.agendaTimeLeft += sec;
        if (state.isRunning) state.agendaEndTime += sec * 1000;
    }
    logEvent(sec >= 0 ? 'add' : 'subtract', String(Math.abs(sec)));
    broadcast();
    res.send('Adjusted');
});

app.get('/api/undo', (req, res) => {
    if (restoreUndo()) {
        logEvent('undo', '');
        res.send('Undone');
    } else {
        res.status(400).send('Nothing to undo');
    }
});

app.get('/api/mode', (req, res) => {
    const validModes = ['countdown', 'countup', 'timeofday', 'logo', 'agenda'];
    if (validModes.includes(req.query.set)) {
        captureUndo();
        if (state.isRunning) {
            const now = Date.now();
            if (req.query.set === 'countdown') {
                countdownEndTime = now + state.timeLeft * 1000;
            } else if (req.query.set === 'countup') {
                countupStartTime = now - state.countupTime * 1000;
            } else if (req.query.set === 'agenda' && state.agendaActive) {
                state.agendaEndTime = now + state.agendaTimeLeft * 1000;
            }
        }
        state.mode = req.query.set;
        logEvent('mode', req.query.set);
        broadcast();
        res.send('Mode updated');
    } else {
        res.status(400).send('Invalid Mode');
    }
});

// --- MESSAGES ---
// Every command takes target=main|timer2|both. Without it the command acts on the Main Timer, as
// before the secondary had messages (the Companion module relies on that). Anything else is a 400.
function messageTargetFrom(req, fallback = 'main') {
    const t = req.query.target;
    if (t === undefined) return fallback;
    return validMessageTarget(t) ? t : null;
}

// the timer states a target stands for: Main keeps message/showMessage on the state itself
function messageStates(target) {
    const list = [];
    if (target === 'main' || target === 'both') list.push(state);
    if (target === 'timer2' || target === 'both') list.push(state.timer2);
    return list;
}

app.get('/api/message/toggle', (req, res) => {
    const target = messageTargetFrom(req);
    if (!target) return res.status(400).send('Invalid target');
    const states = messageStates(target);
    // one timer: flip it. Both: hide both when both are shown, otherwise show both
    const show = states.length === 1 ? !states[0].showMessage : !states.every((st) => st.showMessage);
    states.forEach((st) => { st.showMessage = show; });
    broadcast();
    res.send(show ? 'Message Shown' : 'Message Hidden');
});

app.get('/api/message/set', (req, res) => {
    const target = messageTargetFrom(req);
    if (!target) return res.status(400).send('Invalid target');
    const text = req.query.text || '';
    messageStates(target).forEach((st) => { st.message = text; });
    broadcast();
    res.send('Message Set');
});

app.get('/api/message/trigger', (req, res) => {
    // without a target the message goes where it was saved to go
    const explicit = messageTargetFrom(req, null);
    if (explicit === null && req.query.target !== undefined) return res.status(400).send('Invalid target');
    const index = parseInt(req.query.index);
    if (!isNaN(index) && index >= 0 && index < quickMessages.length) {
        captureUndo();
        const msg = quickMessages[index];
        messageStates(explicit || msg.target).forEach((st) => {
            st.message = msg.text;
            st.showMessage = true;
        });
        logEvent('message', msg.text);
        broadcast();
        res.send('Message Triggered Live');
    } else {
        res.status(400).send('Invalid Message Index');
    }
});

// hiding is always safe: without a target it clears every timer (a quick message that was sent to
// A + B, or to B alone, is cleared by the same Companion action), with a target only that one
app.get('/api/message/hide', (req, res) => {
    const target = messageTargetFrom(req, 'both');
    if (!target) return res.status(400).send('Invalid target');
    messageStates(target).forEach((st) => { st.showMessage = false; });
    broadcast();
    res.send('Message Hidden');
});

app.post('/api/system/logo/upload', (req, res) => {
    const timer = logoTimerFrom(req);
    if (!timer) return res.status(400).send('Unknown timer');
    const image = req.body && req.body.image;
    if (!isImageDataUrl(image)) return res.status(400).send('Image must be a data:image/...;base64 URL');
    setLogo(timer, image);
    broadcast();
    res.send('Logo Uploaded');
});

app.get('/api/system/logo/clear', (req, res) => {
    const timer = logoTimerFrom(req);
    if (!timer) return res.status(400).send('Unknown timer');
    setLogo(timer, '');
    broadcast();
    res.send('Logo Cleared');
});

// The logo as an image, so a page can use it as <img src>. It has no PIN (an <img> cannot send
// one), see READ_ONLY_API.
app.get('/api/logo/:timer', (req, res) => {
    const timer = req.params.timer;
    const image = LOGO_TIMERS.includes(timer) ? logos[timer] : '';
    const m = /^data:(image\/[a-z0-9.+-]+);base64,(.*)$/s.exec(image);
    if (!m) return res.status(404).send('No logo');
    // the logo is only ever shown as an image: an SVG opened directly must not run anything
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(m[1]).send(Buffer.from(m[2], 'base64'));
});

// the strings only (what the pages and the Companion module have always read), and the full list
app.get('/api/messages', (req, res) => res.json(quickMessageTexts()));
app.get('/api/messages/full', (req, res) => res.json(quickMessages));

app.get('/api/messages/add', (req, res) => {
    const text = req.query.text;
    const target = messageTargetFrom(req);
    if (!target) return res.status(400).send('Invalid target');
    if (quickMessages.length >= MAX_QUICK_MESSAGES) {
        return res.status(400).send('Max 5 messages');
    }
    if (text && !quickMessages.some((m) => m.text === text)) {
        quickMessages.push({ text, target });
        saveMessages();
        emitMessages();
    }
    res.send('Added');
});

app.get('/api/messages/remove', (req, res) => {
    const index = parseInt(req.query.index);
    if (!isNaN(index) && index >= 0 && index < quickMessages.length) {
        quickMessages.splice(index, 1);
        saveMessages();
        emitMessages();
    }
    res.send('Removed');
});

// text and target are both optional, but one of them has to be there
app.get('/api/messages/edit', (req, res) => {
    const target = messageTargetFrom(req, null);
    if (target === null && req.query.target !== undefined) return res.status(400).send('Invalid target');
    if (req.query.text === undefined && target === null) return res.status(400).send('Missing text or target');
    const index = parseInt(req.query.index);
    const text = typeof req.query.text === 'string' ? req.query.text : '';
    if (!isNaN(index) && index >= 0 && index < quickMessages.length) {
        // a blank text is ignored, as it always was
        if (text.trim()) quickMessages[index].text = text;
        if (target) quickMessages[index].target = target;
        saveMessages();
        emitMessages();
    }
    res.send('Edited');
});

// --- SETTINGS API ---
app.get('/api/settings', (req, res) => res.json(publicSettings()));

// patch: validated settings. -> 'main' | 'timer2' | 'sync' for the first running timer that the
// patch switches off (its *Enabled key is false), or null when there is none.
const ENABLED_KEYS = { main: 'mainTimerEnabled', timer2: 'timer2Enabled', sync: 'syncEnabled' };
function busyTimerSwitchedOff(patch) {
    if (patch.mainTimerEnabled === false && state.isRunning) return 'main';
    if (patch.timer2Enabled === false && state.timer2.isRunning) return 'timer2';
    if (patch.syncEnabled === false && state.syncTimer.isRunning) return 'sync';
    return null;
}

app.post('/api/settings', (req, res) => {
    if (!req.body) return res.status(400).send('Missing body');
    // all or nothing: one unknown key or invalid value refuses the whole request
    const checked = validateSettingsPatch(req.body);
    if (checked.errors.length) {
        return res.status(400).json({ error: 'invalid_settings', details: checked.errors });
    }
    // a timer that is running cannot be switched off; switching on is always allowed
    const busy = busyTimerSwitchedOff(checked.value);
    if (busy) return res.status(400).json({ error: 'timer_busy', timer: busy });
    Object.assign(settings, checked.value);
    rebindOscIfPortChanged();
    saveSettings();
    state.settings = publicSettings();
    broadcast();
    io.emit('settingsUpdate', publicSettings());
    res.json(publicSettings());
});

// Settings saved from inside this process (the Electron main process remembering a window
// position). It never goes through the PIN, and unlike POST /api/settings it keeps the valid keys
// and reports the invalid ones, because a window position must not be lost to one bad value.
function applyInternalSettings(patch) {
    const checked = validateSettingsPatch(patch || {});
    if (Object.keys(checked.value).length) {
        Object.assign(settings, checked.value);
        rebindOscIfPortChanged();
        saveSettings();
        state.settings = publicSettings();
        broadcast();
        io.emit('settingsUpdate', publicSettings());
    }
    return { value: checked.value, errors: checked.errors };
}

// --- NETWORK ADDRESS (for the Web Timer link) ---
app.get('/api/network', (req, res) => {
    const addresses = [];
    Object.values(os.networkInterfaces()).forEach((list) => {
        (list || []).forEach((i) => {
            // older Node versions report the family as a number
            if ((i.family === 'IPv4' || i.family === 4) && !i.internal) addresses.push(i.address);
        });
    });
    res.json({ port: Number(PORT), addresses });
});

// --- INDICATOR API ---
app.get('/api/indicator', (req, res) => {
    const type = req.query.type;
    const action = req.query.action;
    if (!type || !action) return res.status(400).send('Missing type/action');

    if (action === 'on') {
        settings.statusIndicator = type;
    } else {
        if (settings.statusIndicator === type) settings.statusIndicator = 'none';
    }

    saveSettings();
    state.settings = publicSettings();
    broadcast();
    io.emit('settingsUpdate', publicSettings());
    res.send('Indicator updated');
});

// --- DEFAULT PRESETS API ---
app.get('/api/presets/default', (req, res) => res.json(settings.defaultPresets || []));

app.get('/api/presets/default/edit', (req, res) => {
    const index = parseInt(req.query.index);
    const sec = parseInt(req.query.sec);
    const label = req.query.label || '';
    if (!Array.isArray(settings.defaultPresets)) return res.status(400).send('No presets');
    if (isNaN(index) || index < 0 || index >= settings.defaultPresets.length) return res.status(400).send('Invalid index');
    if (isNaN(sec) || sec < 0) return res.status(400).send('Invalid seconds');
    settings.defaultPresets[index] = { label: label || formatPresetLabel(sec), seconds: sec };
    saveSettings();
    state.settings = publicSettings();
    io.emit('settingsUpdate', publicSettings());
    res.send('Preset edited');
});

// --- CUSTOM PRESETS API ---
app.get('/api/presets', (req, res) => res.json(settings.customPresets || []));

app.get('/api/presets/add', (req, res) => {
    const sec = parseInt(req.query.sec);
    const label = req.query.label || '';
    if (isNaN(sec) || sec <= 0) return res.status(400).send('Invalid seconds');
    if (!Array.isArray(settings.customPresets)) settings.customPresets = [];
    settings.customPresets.push({ label: label || formatPresetLabel(sec), seconds: sec });
    saveSettings();
    state.settings = publicSettings();
    io.emit('settingsUpdate', publicSettings());
    res.send('Preset added');
});

app.get('/api/presets/remove', (req, res) => {
    const index = parseInt(req.query.index);
    if (!Array.isArray(settings.customPresets)) settings.customPresets = [];
    if (!isNaN(index) && index >= 0 && index < settings.customPresets.length) {
        settings.customPresets.splice(index, 1);
        saveSettings();
        state.settings = publicSettings();
        io.emit('settingsUpdate', publicSettings());
    }
    res.send('Preset removed');
});

// --- EVENT PROFILES (export/import) ---
app.get('/api/profile/export', (req, res) => {
    res.setHeader('Content-Disposition', 'attachment; filename="smart-timer-pro-profile.json"');
    res.json({
        app: 'Smart Timer Pro',
        profileVersion: 1,
        exportedAt: new Date().toISOString(),
        settings: publicSettings(),
        quickMessages: quickMessageTexts(),
        quickMessageTargets: quickMessages.map((m) => m.target),
        logoData: logos.main,
        logo2Data: logos.timer2
    });
});

app.post('/api/profile/import', (req, res) => {
    if (!req.body) return res.status(400).send('Missing body');

    if (Array.isArray(req.body.quickMessages)) {
        // the destinations go by position in the list as exported; a profile from before phase 6
        // has none, then every message goes to the main timer
        const targets = Array.isArray(req.body.quickMessageTargets) ? req.body.quickMessageTargets : [];
        const imported = [];
        req.body.quickMessages.forEach((text, i) => {
            if (typeof text === 'string') imported.push({ text, target: validMessageTarget(targets[i]) ? targets[i] : 'main' });
        });
        quickMessages = imported.slice(0, MAX_QUICK_MESSAGES);
        saveMessages();
        emitMessages();
    }

    // a profile from v3 has no logo2Data: then the second logo stays as it is.
    // An empty value clears the logo, a value that is not an image is ignored.
    [['main', 'logoData'], ['timer2', 'logo2Data']].forEach(([timer, key]) => {
        const value = req.body[key];
        if (value === undefined) return;
        if (!value) setLogo(timer, '');
        else if (isImageDataUrl(value)) setLogo(timer, value);
    });

    if (req.body.settings && typeof req.body.settings === 'object') {
        // a profile from an older version may carry keys that no longer exist or values that are
        // no longer valid: those are left out, the rest is imported
        // a profile from v3.0.1 kept the Pixera IP in syncHost
        const profileSettings = Object.prototype.hasOwnProperty.call(req.body.settings, 'syncHost')
            ? migrateSavedSettings(req.body.settings)
            : req.body.settings;
        const importable = validateSettingsPatch(profileSettings).value;
        // as in POST /api/settings a running timer cannot be switched off, but an import does not
        // fail for it: the refused *Enabled:false keys are dropped and the rest is imported
        for (let busy = busyTimerSwitchedOff(importable); busy; busy = busyTimerSwitchedOff(importable)) {
            delete importable[ENABLED_KEYS[busy]];
        }
        Object.assign(settings, importable);
        rebindOscIfPortChanged();
        saveSettings();
    }

    state.settings = publicSettings();
    broadcast();
    io.emit('settingsUpdate', publicSettings());
    res.send('Profile imported');
});

// --- AGENDA (RUNDOWN) API ---
function advanceAgenda() {
    const items = settings.agenda || [];
    const next = state.agendaIndex + 1;
    if (next < items.length) {
        state.agendaIndex = next;
        state.agendaName = items[next].name || 'Session ' + (next + 1);
        state.agendaTotal = items[next].seconds || 0;
        state.agendaTimeLeft = state.agendaTotal;
        state.agendaEndTime = Date.now() + state.agendaTotal * 1000;
        logEvent('agenda_session', state.agendaName);
        if (state.agendaTotal === 0) {
            advanceAgenda();
            return;
        }
    } else {
        state.agendaActive = false;
        state.agendaIndex = -1;
        state.agendaName = '';
        state.agendaTimeLeft = 0;
        state.agendaTotal = 0;
        state.agendaEndTime = null;
        state.isRunning = false;
        state.mode = 'countdown';
        logEvent('agenda_end', '');
    }
}

app.get('/api/agenda', (req, res) => {
    res.json({
        items: settings.agenda || [],
        autoNext: state.agendaAutoNext,
        active: state.agendaActive,
        index: state.agendaIndex,
        name: state.agendaName,
        timeLeft: state.agendaTimeLeft,
        total: state.agendaTotal
    });
});

app.post('/api/agenda/add', (req, res) => {
    const name = (req.body && req.body.name) || '';
    const seconds = parseInt(req.body && req.body.seconds);
    if (!name.trim() || isNaN(seconds) || seconds <= 0) {
        return res.status(400).send('Invalid name or seconds');
    }
    if (!Array.isArray(settings.agenda)) settings.agenda = [];
    settings.agenda.push({ name: name.trim(), seconds });
    saveSettings();
    state.settings = publicSettings();
    broadcast();
    io.emit('settingsUpdate', publicSettings());
    res.send('Agenda item added');
});

app.get('/api/agenda/remove', (req, res) => {
    const index = parseInt(req.query.index);
    if (!Array.isArray(settings.agenda)) settings.agenda = [];
    if (!isNaN(index) && index >= 0 && index < settings.agenda.length) {
        settings.agenda.splice(index, 1);
        if (state.agendaActive && index === state.agendaIndex) {
            state.agendaActive = false;
            state.agendaIndex = -1;
            state.agendaName = '';
            state.agendaTimeLeft = 0;
            state.agendaTotal = 0;
            state.agendaEndTime = null;
        } else if (state.agendaActive && index < state.agendaIndex) {
            state.agendaIndex--;
        }
        saveSettings();
        state.settings = publicSettings();
        broadcast();
        io.emit('settingsUpdate', publicSettings());
    }
    res.send('Removed');
});

app.post('/api/agenda/edit', (req, res) => {
    const index = parseInt(req.body && req.body.index);
    const name = (req.body && req.body.name) || '';
    const seconds = parseInt(req.body && req.body.seconds);
    if (!Array.isArray(settings.agenda)) settings.agenda = [];
    if (isNaN(index) || index < 0 || index >= settings.agenda.length) {
        return res.status(400).send('Invalid index');
    }
    if (!name.trim() || isNaN(seconds) || seconds <= 0) {
        return res.status(400).send('Invalid name or seconds');
    }
    settings.agenda[index] = { name: name.trim(), seconds };
    if (state.agendaActive && index === state.agendaIndex) {
        state.agendaName = name.trim();
        state.agendaTotal = seconds;
        state.agendaTimeLeft = seconds;
        state.agendaEndTime = Date.now() + seconds * 1000;
    }
    saveSettings();
    state.settings = publicSettings();
    broadcast();
    io.emit('settingsUpdate', publicSettings());
    res.send('Agenda item edited');
});

app.get('/api/agenda/setAutoNext', (req, res) => {
    state.agendaAutoNext = req.query.value === 'true' || req.query.value === '1';
    settings.agendaAutoNext = state.agendaAutoNext;
    saveSettings();
    state.settings = publicSettings();
    io.emit('settingsUpdate', publicSettings());
    res.send('Auto-next updated');
});

app.get('/api/agenda/start', (req, res) => {
    const items = settings.agenda || [];
    if (items.length === 0) return res.status(400).send('Agenda is empty');
    captureUndo();
    let index = parseInt(req.query.index);
    if (isNaN(index) || index < 0 || index >= items.length) index = 0;
    state.agendaIndex = index;
    state.agendaName = items[index].name || 'Session ' + (index + 1);
    state.agendaTotal = items[index].seconds;
    state.agendaTimeLeft = state.agendaTotal;
    state.agendaEndTime = Date.now() + state.agendaTotal * 1000;
    state.agendaActive = true;
    state.mode = 'agenda';
    state.isRunning = true;
    logEvent('agenda_start', state.agendaName);
    broadcast();
    res.send('Agenda started');
});

app.get('/api/agenda/next', (req, res) => {
    if (!state.agendaActive) return res.status(400).send('Agenda not active');
    captureUndo();
    advanceAgenda();
    broadcast();
    res.send('Next session');
});

app.get('/api/agenda/stop', (req, res) => {
    captureUndo();
    state.agendaActive = false;
    state.agendaIndex = -1;
    state.agendaName = '';
    state.agendaTimeLeft = 0;
    state.agendaTotal = 0;
    state.agendaEndTime = null;
    state.isRunning = false;
    state.mode = 'countdown';
    logEvent('agenda_stop', '');
    broadcast();
    res.send('Agenda stopped');
});

function formatPresetLabel(totalSeconds) {    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    if (h > 0) {
        return `${h}h${m.toString().padStart(2, '0')}m${s.toString().padStart(2, '0')}s`;
    }
    if (m > 0) {
        return `${m}m${s.toString().padStart(2, '0')}s`;
    }
    return `${s}s`;
}

// --- AUDIO API ---
app.post('/api/audio/upload', (req, res) => {
    const { type, audio } = req.body;
    if (!type || !audio) return res.status(400).send('Missing type or audio data');

    if (type === 'end') {
        audioEnd = audio;
        saveAudioEnd();
    } else if (type === 'warning') {
        audioWarning = audio;
        saveAudioWarning();
    } else if (type === 'danger') {
        audioDanger = audio;
        saveAudioDanger();
    } else {
        return res.status(400).send('Invalid audio type');
    }
    io.emit('audioUpdate', { audioEnd, audioWarning, audioDanger });
    res.send('Audio uploaded');
});

app.get('/api/audio/clear', (req, res) => {
    const type = req.query.type;
    if (type === 'end') {
        audioEnd = '';
        if (fs.existsSync(audioEndFile)) fs.unlinkSync(audioEndFile);
    } else if (type === 'warning') {
        audioWarning = '';
        if (fs.existsSync(audioWarningFile)) fs.unlinkSync(audioWarningFile);
    } else if (type === 'danger') {
        audioDanger = '';
        if (fs.existsSync(audioDangerFile)) fs.unlinkSync(audioDangerFile);
    } else {
        return res.status(400).send('Missing type');
    }
    io.emit('audioUpdate', { audioEnd, audioWarning, audioDanger });
    res.send('Audio cleared');
});

app.get('/api/audio', (req, res) => {
    res.json({ audioEnd, audioWarning, audioDanger });
});

// the clock text Companion shows: "MM:SS" with a leading "-" when negative, and the "+MM:SS" overtime text
function formatClock(seconds) {
    const abs = Math.abs(seconds);
    const text = Math.floor(abs / 60).toString().padStart(2, '0') + ':' + (abs % 60).toString().padStart(2, '0');
    return { time: (seconds < 0 ? '-' : '') + text, overTime: seconds < 0 ? '+' + text : '' };
}

app.get('/api/companion', (req, res) => {
    const active = state.mode === 'countup' ? state.countupTime : state.timeLeft;
    const main = formatClock(active);
    const t2 = state.timer2;
    const t2Active = t2.mode === 'countup' ? t2.countupTime : t2.timeLeft;
    const second = formatClock(t2Active);

    res.json({
        time: main.time,
        running: state.isRunning,
        msg_active: state.showMessage,
        raw_seconds: active,
        over_time: main.overTime,
        mode: state.mode,
        alertLevel: state.alertLevel,
        messages: quickMessageTexts(),
        messageTargets: quickMessages.map((m) => m.target),
        agendaActive: state.agendaActive,
        agendaName: state.agendaName,
        agendaTimeLeft: state.agendaTimeLeft,
        agendaTotal: state.agendaTotal,
        main: {
            enabled: settings.mainTimerEnabled !== false,
            name: settings.mainTimerName || '',
            message: state.message || '',
            showMessage: !!state.showMessage
        },
        timer2: {
            enabled: settings.timer2Enabled !== false,
            name: settings.timer2Name || '',
            message: t2.message || '',
            showMessage: !!t2.showMessage,
            mode: t2.mode,
            running: t2.isRunning,
            alertLevel: t2.alertLevel,
            raw_seconds: t2Active,
            time: second.time,
            over_time: second.overTime
        },
        syncEnabled: settings.syncEnabled !== false,
        syncTime: Math.round(state.syncTimer.timeLeft),
        syncTimeMs: Math.round(state.syncTimer.timeLeft * 1000),
        syncConnected: state.syncTimer.connected,
        syncRunning: state.syncTimer.isRunning,
        syncFollowing: state.syncTimer.following,
        syncSource: state.syncTimer.sourceLabel
    });
});

// --- SESSION LOG API ---
app.get('/api/log', (req, res) => res.json(sessionLog));

app.get('/api/log/export', (req, res) => {
    const rows = ['time,type,label'];
    sessionLog.forEach((e) => {
        rows.push([e.time, e.type, '"' + String(e.label).replace(/"/g, '""') + '"'].join(','));
    });
    res.setHeader('Content-Disposition', 'attachment; filename="smart-timer-pro-session-log.csv"');
    res.setHeader('Content-Type', 'text/csv');
    res.send(rows.join('\r\n'));
});

app.get('/api/log/clear', (req, res) => {
    sessionLog = [];
    if (sessionLogFile) {
        try { fs.writeFileSync(sessionLogFile, JSON.stringify([])); } catch (e) {}
    }
    res.send('Log cleared');
});

// --- SOCKET.IO ---
io.on('connection', (socket) => {
    state.settings = publicSettings();
    socket.emit('stateUpdate', state);
    socket.emit('messagesUpdate', quickMessageTexts());
    socket.emit('messagesFull', quickMessages);
    socket.emit('settingsUpdate', publicSettings());
    socket.emit('audioUpdate', { audioEnd, audioWarning, audioDanger });
});

// --- STATIC FILES ---
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

function ensureCertificate(dir) {
    const forge = require('node-forge');
    const certFile = path.join(dir, 'https-cert.pem');
    const keyFile = path.join(dir, 'https-key.pem');
    if (fs.existsSync(certFile) && fs.existsSync(keyFile)) {
        return { cert: fs.readFileSync(certFile, 'utf8'), key: fs.readFileSync(keyFile, 'utf8') };
    }
    const pki = forge.pki;
    const keys = pki.rsa.generateKeyPair(2048);
    const cert = pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytesSync(8));
    cert.validity.notBefore = new Date(Date.now() - 86400000);
    cert.validity.notAfter = new Date(Date.now() + 10 * 365 * 86400000);
    const attrs = [
        { name: 'commonName', value: 'Smart Timer Pro' },
        { name: 'organizationName', value: 'smartchoice' },
    ];
    cert.setSubject(attrs);
    cert.setIssuer(attrs);
    cert.setExtensions([
        { name: 'basicConstraints', cA: true },
        { name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }] },
    ]);
    cert.sign(keys.privateKey, forge.md.sha256.create());
    const pemCert = pki.certificateToPem(cert);
    const pemKey = pki.privateKeyToPem(keys.privateKey);
    fs.writeFileSync(certFile, pemCert);
    fs.writeFileSync(keyFile, pemKey);
    return { cert: pemCert, key: pemKey };
}

function startListening() {
    server.on('error', (e) => {
        if (e && e.code === 'EADDRINUSE') {
            console.error(`Port ${PORT} is already in use. Is another instance of Smart Timer Pro running?`);
        } else {
            console.error('Server error:', e);
        }
    });

    if (settings.httpsEnabled) {
        try {
            const { key, cert } = ensureCertificate(dataDir);
            httpsServer = https.createServer({ key, cert }, app);
            httpsServer.on('error', server.listeners('error')[0]);
            io.attach(httpsServer);
            httpsServer.listen(PORT, HOST, () => console.log(`Smart Timer Pro secure server running on port ${PORT}`));
            return;
        } catch (e) {
            console.error('Could not start HTTPS, falling back to HTTP:', e);
        }
    }

    server.listen(PORT, HOST, () => console.log(`Smart Timer Pro server running on port ${PORT}`));
}

if (!messagesFile) {
    init({ dataDir: process.env.STP_DATA_DIR || __dirname });
}
startListening();

module.exports = { app, io, state, init, getSettings, startListening, applyInternalSettings, get server() { return httpsServer || server; } };

function getSettings() {
    return settings;
}