'use strict';

// The HTTP side of the module. Every request has a timeout: one that never answers (the PC went to
// sleep, the cable was pulled) must not hold the status poll, which runs one request at a time.
// The host, port and PIN are read on every call, so a change in the
// connection settings takes effect at once (v4.0.0 captured the port and the PIN once).

const DEFAULT_TIMEOUT_MS = 1500;

function createClient({ getConfig, fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    const doFetch = fetchImpl || ((...args) => fetch(...args));

    const base = () => {
        const cfg = getConfig() || {};
        if (!cfg.host) return null;
        return { origin: `http://${cfg.host}:${cfg.port || '3000'}/api/`, pin: cfg.pin || '' };
    };

    async function getStatus() {
        const target = base();
        if (!target) return { ok: false, reason: 'noconfig' };
        try {
            const res = await doFetch(target.origin + 'companion', { signal: AbortSignal.timeout(timeoutMs) });
            if (!res.ok) return { ok: false, reason: 'http', status: res.status };
            return { ok: true, data: await res.json() };
        } catch (e) {
            return { ok: false, reason: 'down' };
        }
    }

    // path is relative to /api/, e.g. 'reset?sec=60'
    async function send(path) {
        const target = base();
        if (!target) return { ok: false, reason: 'noconfig' };
        const sep = path.includes('?') ? '&' : '?';
        const url = target.origin + path + (target.pin ? sep + 'pin=' + encodeURIComponent(target.pin) : '');
        try {
            const res = await doFetch(url, { signal: AbortSignal.timeout(timeoutMs) });
            if (res.status === 401) return { ok: false, reason: 'auth', status: 401 };
            if (!res.ok) return { ok: false, reason: 'http', status: res.status };
            return { ok: true };
        } catch (e) {
            return { ok: false, reason: 'down' };
        }
    }

    return { getStatus, send };
}

module.exports = { createClient };
