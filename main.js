const { app, BrowserWindow, ipcMain, screen, dialog, Tray, Menu, nativeImage, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const outputLib = require('./lib/outputs');

// Updates download automatically once the user clicks CHECK FOR UPDATES
autoUpdater.autoDownload = true;

let mainWindow = null;
let serverInstance = null;
let tray = null;
let isQuitting = false;
let httpsEnabled = false;

const pageProtocol = () => (httpsEnabled ? 'https' : 'http');

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        showMainWindow();
    });
}

function sendTimerCommand(cmd) {
    // /api/... asks for the PIN whenever one is set
    let pin = '';
    try { pin = serverInstance.getSettings().apiPin; } catch (e) { /* no PIN */ }
    fetch(outputLib.withPin(pageProtocol() + `://127.0.0.1:3000/api/${cmd}`, pin)).catch(() => {});
}

function showMainWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        if (!mainWindow.isVisible()) mainWindow.show();
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    } else {
        createMainWindow();
    }
}

function createTray() {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
    tray = new Tray(icon);
    tray.setToolTip('Smart Timer Pro');

    const menu = Menu.buildFromTemplate([
        { label: 'Open Smart Timer Pro', click: () => showMainWindow() },
        { type: 'separator' },
        { label: 'GO / Pause', click: () => sendTimerCommand('toggle_playback') },
        { label: 'Reset Timer', click: () => sendTimerCommand('reset') },
        { type: 'separator' },
        { label: 'Quit', click: () => { isQuitting = true; app.quit(); } },
    ]);
    tray.setContextMenu(menu);
    tray.on('click', () => showMainWindow());
}

function startServer() {
    try {
        const userDataPath = app.getPath('userData');
        const server = require('./server.js');
        server.init({ dataDir: userDataPath });
        serverInstance = server;

        // If HTTPS is enabled, Electron needs to accept the self-signed certificate
        try {
            const settingsPath = path.join(userDataPath, 'settings.json');
            const saved = JSON.parse(require('fs').readFileSync(settingsPath, 'utf8'));
            httpsEnabled = saved.httpsEnabled === true;
        } catch (e) {
            httpsEnabled = false;
        }
        if (httpsEnabled) {
            app.commandLine.appendSwitch('ignore-certificate-errors');
        }

        server.startListening();
    } catch (e) {
        dialog.showErrorBox(
            'Smart Timer Pro',
            'Could not start the server (port 3000 may be in use by another application).\n\n' + (e && e.message ? e.message : e)
        );
        app.quit();
    }
}

function createMainWindow() {
    mainWindow = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 1100,
        minHeight: 700,
        title: 'Smart Timer Pro - Moderator',
        icon: path.join(__dirname, 'assets', 'icon.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        },
        backgroundColor: '#090d15',
        show: false
    });

    mainWindow.loadURL(pageProtocol() + '://127.0.0.1:3000/');
    mainWindow.setMenuBarVisibility(false);

    // The WEB TIMER (remote control) opens as a dedicated, fully resizable
    // window so it can be sized freely on any device/screen.
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (String(url).includes('remote.html')) {
            const remoteWin = new BrowserWindow({
                width: 440,
                height: 860,
                minWidth: 340,
                minHeight: 560,
                resizable: true,
                maximizable: true,
                title: 'Smart Timer Pro - Web Timer',
                icon: path.join(__dirname, 'assets', 'icon.png'),
                autoHideMenuBar: true,
                useContentSize: true,
                webPreferences: {
                    contextIsolation: true,
                    nodeIntegration: false
                }
            });
            remoteWin.loadURL(url);
            return { action: 'deny' };
        }
        return { action: 'allow' };
    });

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });

    // Closing the window (X) closes the main window AND every output (display or window).
    // The app keeps running in the system tray; "Open Smart Timer Pro" brings it back.
    mainWindow.on('close', (e) => {
        if (!isQuitting) {
            e.preventDefault();
            closeAllOutputs();
            mainWindow.hide();
        }
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
        closeAllOutputs();
    });
}

// --- OUTPUTS (Display and Window of each timer) ---
// One manager for the three timers. outputLib.TIMERS describes them; lib/outputs.js holds the
// pure rules (which screen, window options, exclusion), this part owns the real windows.
const OUTPUT_TIMERS = Object.keys(outputLib.TIMERS);
const outputWindows = {};   // outputWindows[timer][kind] = { win, displayId } while open
const outputWanted = {};    // outputWanted[timer][kind] = true while the output must stay open
OUTPUT_TIMERS.forEach((t) => {
    outputWindows[t] = { display: null, window: null };
    outputWanted[t] = { display: false, window: false };
});

function outputSettings() {
    try {
        return (serverInstance && serverInstance.getSettings && serverInstance.getSettings()) || {};
    } catch (e) {
        return {};
    }
}

function getOutputStatus() {
    const status = {};
    OUTPUT_TIMERS.forEach((t) => {
        status[t] = { display: !!outputWindows[t].display, window: !!outputWindows[t].window };
    });
    return status;
}

function broadcastOutputStatus() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        try { mainWindow.webContents.send('output-status', getOutputStatus()); } catch (e) { /* ignore */ }
    }
}

function broadcastDisplaysChanged() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        try { mainWindow.webContents.send('displays-changed'); } catch (e) { /* ignore */ }
    }
}

function forgetOutput(timerKey, kind, entry) {
    if (outputWindows[timerKey][kind] !== entry) return;
    outputWindows[timerKey][kind] = null;
    broadcastOutputStatus();
}

function openOutput(timerKey, kind) {
    // a switched-off timer opens nothing: this covers the IPC call, the tray and autoOpenPresenter
    const settings = outputSettings();
    if (!outputLib.isTimerEnabled(timerKey, settings)) return { ok: false, reason: 'disabled' };
    const timer = outputLib.TIMERS[timerKey];
    const displays = screen.getAllDisplays();
    const check = outputLib.canOpen(getOutputStatus(), timerKey, kind, displays);
    if (!check.ok) return check;

    const opts = outputLib.windowOutputOptions(timerKey, kind, {
        displays: displays,
        settings: settings,
        transparent: !!timer.bgModeKey && settings[timer.bgModeKey] === 'transparent'
    });
    if (!opts) return { ok: false, reason: 'no_display' };
    opts.icon = path.join(__dirname, 'assets', 'icon.png');
    opts.webPreferences = {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false
    };

    const target = kind === 'display' ? outputLib.pickDisplay(displays, settings[timer.displayIdKey]) : null;
    const win = new BrowserWindow(opts);
    const entry = { win: win, displayId: target ? target.id : null };
    outputWindows[timerKey][kind] = entry;
    outputWanted[timerKey][kind] = true;

    win.loadURL(outputLib.outputUrl(timerKey, pageProtocol() + '://127.0.0.1:3000'));
    win.once('ready-to-show', () => {
        if (!win.isDestroyed()) win.show();
    });

    if (kind === 'window') rememberOutputBounds(timerKey, win);

    // X on the window (or closeOutput) closes the output for good: no auto-reopen
    win.on('close', () => {
        outputWanted[timerKey][kind] = false;
        forgetOutput(timerKey, kind, entry);
    });

    // A window that goes away while the output is still wanted (renderer crash) comes back
    win.on('closed', () => {
        forgetOutput(timerKey, kind, entry);
        if (outputWanted[timerKey][kind] && !isQuitting) scheduleOutputRecovery(timerKey, kind);
    });

    win.webContents.on('render-process-gone', () => {
        if (!outputWanted[timerKey][kind] || isQuitting) return;
        if (!win.isDestroyed()) win.destroy();
    });

    broadcastOutputStatus();
    return { ok: true };
}

function scheduleOutputRecovery(timerKey, kind) {
    setTimeout(() => {
        if (!outputWanted[timerKey][kind] || isQuitting || outputWindows[timerKey][kind]) return;
        // the same output again; refused (other output open, screen gone) means it stays closed
        const result = openOutput(timerKey, kind);
        if (!result.ok) {
            outputWanted[timerKey][kind] = false;
            broadcastOutputStatus();
        }
    }, 2000);
}

// Remember the position and size of a Window output (800 ms after the last move or resize)
function rememberOutputBounds(timerKey, win) {
    const keys = outputLib.TIMERS[timerKey].boundsKeys;
    let saveTimer = null;
    const save = () => {
        saveTimer = null;
        if (win.isDestroyed() || win.isMinimized() || !serverInstance || !serverInstance.applyInternalSettings) return;
        const b = win.getBounds();
        const patch = {};
        patch[keys.x] = b.x;
        patch[keys.y] = b.y;
        patch[keys.w] = b.width;
        patch[keys.h] = b.height;
        try { serverInstance.applyInternalSettings(patch); } catch (e) { /* ignore */ }
    };
    const schedule = () => {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 800);
    };
    const events = ['moved', 'resized'];
    // Electron only sends moved/resized on Windows and macOS
    if (process.platform === 'linux') events.push('move', 'resize');
    events.forEach((name) => win.on(name, schedule));
    win.on('closed', () => {
        if (saveTimer) clearTimeout(saveTimer);
    });
}

// kind omitted closes both kinds of that timer
function closeOutput(timerKey, kind) {
    if (!outputLib.TIMERS[timerKey]) return { ok: false };
    const kinds = kind ? [kind] : outputLib.KINDS;
    kinds.forEach((k) => {
        if (!outputWindows[timerKey] || !(k in outputWindows[timerKey])) return;
        outputWanted[timerKey][k] = false;
        const entry = outputWindows[timerKey][k];
        if (entry) {
            forgetOutput(timerKey, k, entry);
            if (!entry.win.isDestroyed()) entry.win.close();
        }
    });
    return { ok: true };
}

function closeAllOutputs() {
    OUTPUT_TIMERS.forEach((t) => closeOutput(t));
}

// An unplugged screen closes the Display that was on it (and it stays closed)
function closeLostDisplays() {
    const open = [];
    OUTPUT_TIMERS.forEach((t) => {
        const entry = outputWindows[t].display;
        if (entry) open.push({ timerKey: t, displayId: entry.displayId });
    });
    outputLib.lostDisplayOutputs(open, screen.getAllDisplays()).forEach((t) => closeOutput(t, 'display'));
}

function autoOpenPresenter() {
    const external = outputLib.externalDisplays(screen.getAllDisplays()).length > 0;
    openOutput('main', external ? 'display' : 'window');
}

// --- IPC HANDLERS ---
ipcMain.handle('open-output', (event, timerKey, kind) => {
    if (!outputLib.TIMERS[timerKey] || outputLib.KINDS.indexOf(kind) < 0) return { ok: false, reason: 'invalid' };
    return openOutput(timerKey, kind);
});

ipcMain.handle('close-output', (event, timerKey, kind) => {
    if (kind !== undefined && kind !== null && outputLib.KINDS.indexOf(kind) < 0) return { ok: false };
    return closeOutput(timerKey, kind || undefined);
});

ipcMain.handle('get-output-status', () => getOutputStatus());

ipcMain.handle('open-web-timer', (event, timerKey) => {
    if (!outputLib.TIMERS[timerKey]) return { ok: false };
    return shell.openExternal(outputLib.outputUrl(timerKey, pageProtocol() + '://127.0.0.1:3000'))
        .then(() => ({ ok: true }), () => ({ ok: false }));
});

ipcMain.handle('get-displays', () => {
    return screen.getAllDisplays().map((d, i) => ({
        id: d.id,
        index: i,
        width: d.bounds.width,
        height: d.bounds.height,
        primary: i === 0
    }));
});

ipcMain.handle('get-app-info', () => {
    return {
        version: app.getVersion(),
        packaged: app.isPackaged
    };
});

ipcMain.handle('check-for-updates', async () => {
    if (!app.isPackaged) {
        return { status: 'dev', message: 'Auto-update only works in the installed app.' };
    }
    try {
        const result = await autoUpdater.checkForUpdates();
        return result ? { status: result.updateInfo.version ? 'checking' : 'checking' } : { status: 'checking' };
    } catch (e) {
        return { status: 'error', message: e && e.message ? e.message : String(e) };
    }
});

function broadcastUpdateStatus(data) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update-status', data);
    }
}

// --- APP LIFECYCLE ---
app.whenReady().then(() => {
    startServer();
    createTray();
    createMainWindow();

    // A screen that goes away takes its Display output with it
    screen.on('display-removed', closeLostDisplays);
    screen.on('display-metrics-changed', closeLostDisplays);
    // a screen that appears (or goes away) is told to the operator page, so Display becomes available
    // without a reload
    ['display-added', 'display-removed', 'display-metrics-changed'].forEach((name) => {
        screen.on(name, broadcastDisplaysChanged);
    });

    // Optionally open the main timer output automatically at startup
    // (Display when there is an external monitor, otherwise a Window)
    try {
        const settingsPath = path.join(app.getPath('userData'), 'settings.json');
        const saved = JSON.parse(require('fs').readFileSync(settingsPath, 'utf8'));
        if (saved.autoOpenPresenter === true) {
            setTimeout(() => autoOpenPresenter(), 1500);
        }
    } catch (e) {
        // no saved settings yet
    }

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createMainWindow();
        }
    });

    // Updates are only checked manually (Settings > Updates > CHECK FOR UPDATES)
    // — never automatically at launch.
});

autoUpdater.on('checking-for-update', () => {
    broadcastUpdateStatus({ status: 'checking', message: 'Checking for updates...' });
});

autoUpdater.on('update-available', (info) => {
    console.log('Update available, downloading...');
    broadcastUpdateStatus({ status: 'downloading', message: 'Update ' + info.version + ' found — downloading...' });
});

autoUpdater.on('update-not-available', () => {
    broadcastUpdateStatus({ status: 'uptodate', message: 'You are running the latest version.' });
});

autoUpdater.on('error', (e) => {
    broadcastUpdateStatus({ status: 'error', message: 'Update check failed: ' + (e && e.message ? e.message : e) });
});

autoUpdater.on('update-downloaded', (info) => {
    broadcastUpdateStatus({ status: 'ready', message: 'Version ' + info.version + ' ready — restart to install.' });
    dialog.showMessageBox({
        type: 'info',
        title: 'Smart Timer Pro — Update Ready',
        message: `Version ${info.version} is ready to install.`,
        detail: 'The update has been downloaded. Restart now to install it?',
        buttons: ['Restart Now', 'Later'],
        defaultId: 0
    }).then((r) => {
        if (r.response === 0) {
            isQuitting = true;
            autoUpdater.quitAndInstall();
        }
    });
});

// Keep the app (and timer) alive when all windows are hidden/closed
app.on('window-all-closed', () => {
    // No quit: the app lives in the system tray
});

app.on('before-quit', () => {
    isQuitting = true;
    closeAllOutputs();
});
