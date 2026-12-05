'use strict';

// Turns whatever GET /api/companion returned (a v4.0.0 app has no timer2, main or messageTargets;
// a failed poll has nothing) into one shape the rest of the module can rely on.

const TARGETS = ['main', 'timer2', 'both'];

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v) => (typeof v === 'string' ? v : '');
const pad2 = (n) => String(n).padStart(2, '0');

function normalizeStatus(input) {
    const d = input && typeof input === 'object' ? input : {};
    const main = d.main && typeof d.main === 'object' ? d.main : null;
    const t2 = d.timer2 && typeof d.timer2 === 'object' ? d.timer2 : null;
    const texts = Array.isArray(d.messages) ? d.messages : [];
    const targets = Array.isArray(d.messageTargets) ? d.messageTargets : [];

    return {
        main: {
            name: main ? str(main.name) : '',
            enabled: main ? main.enabled !== false : true,
            mode: str(d.mode) || 'countdown',
            running: !!d.running,
            raw: num(d.raw_seconds),
            time: str(d.time) || '00:00',
            overTime: str(d.over_time),
            alertLevel: str(d.alertLevel) || 'normal',
            message: main ? str(main.message) : '',
            showMessage: main ? !!main.showMessage : !!d.msg_active,
        },
        timer2: t2
            ? {
                  name: str(t2.name),
                  enabled: t2.enabled !== false,
                  mode: str(t2.mode) || 'countdown',
                  running: !!t2.running,
                  raw: num(t2.raw_seconds),
                  time: str(t2.time) || '00:00',
                  overTime: str(t2.over_time),
                  alertLevel: str(t2.alertLevel) || 'normal',
                  message: str(t2.message),
                  showMessage: !!t2.showMessage,
              }
            : null,
        messages: texts.map((text, i) => ({
            text: str(text),
            target: TARGETS.includes(targets[i]) ? targets[i] : 'main',
        })),
        sync: {
            enabled: d.syncEnabled !== false,
            connected: !!d.syncConnected,
            following: !!d.syncFollowing,
            running: !!d.syncRunning,
            source: str(d.syncSource),
            ms: Math.max(0, num(d.syncTimeMs)),
        },
        agenda: {
            active: !!d.agendaActive,
            name: str(d.agendaName),
            timeLeft: num(d.agendaTimeLeft),
            total: num(d.agendaTotal),
        },
    };
}

// 'off' | 'idle' | 'normal' | 'warning' | 'danger' | 'expired'
function timerState(t) {
    if (!t || t.enabled === false) return 'off';
    if (t.alertLevel === 'expired') return 'expired';
    if (!t.running) return 'idle';
    if (t.alertLevel === 'warning' || t.alertLevel === 'danger') return t.alertLevel;
    return 'normal';
}

function clockParts(raw) {
    const abs = Math.abs(raw);
    return {
        sign: raw < 0 ? '-' : '',
        hours: pad2(Math.floor(abs / 3600)),
        minutes: pad2(Math.floor((abs % 3600) / 60)),
        seconds: pad2(abs % 60),
    };
}

function targetLetter(target) {
    if (target === 'main') return 'A';
    if (target === 'timer2') return 'B';
    if (target === 'both') return 'A+B';
    return '';
}

module.exports = { normalizeStatus, timerState, clockParts, targetLetter };
