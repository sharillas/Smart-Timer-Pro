const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    openOutput: (timer, kind) => ipcRenderer.invoke('open-output', timer, kind),
    closeOutput: (timer, kind) => ipcRenderer.invoke('close-output', timer, kind),
    getOutputStatus: () => ipcRenderer.invoke('get-output-status'),
    onOutputStatus: (callback) => {
        ipcRenderer.on('output-status', (event, status) => callback(status));
    },
    openWebTimer: (timer) => ipcRenderer.invoke('open-web-timer', timer),
    // Escape in presenter.html closes the output that shows it (kind omitted: Display or Window)
    closePresenter: () => ipcRenderer.invoke('close-output', 'main'),
    closeTimer2Presenter: () => ipcRenderer.invoke('close-output', 'timer2'),
    closeSyncPresenter: () => ipcRenderer.invoke('close-output', 'sync'),
    // Kept until Task 3 rewrites the operator page: index.html registers these when it loads
    onSyncPresenterStatus: () => {},
    onTimer2PresenterStatus: () => {},
    getDisplays: () => ipcRenderer.invoke('get-displays'),
    checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
    getAppInfo: () => ipcRenderer.invoke('get-app-info'),
    onUpdateStatus: (callback) => {
        ipcRenderer.on('update-status', (event, data) => callback(data));
    }
});
