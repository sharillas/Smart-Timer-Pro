'use strict';

const { clockParts, targetLetter, timerState } = require('./status');

const SLOTS = 10;
const EMPTY_SLOT = '(Empty Slot)';
const pad2 = (n) => String(n).padStart(2, '0');
const mmss = (seconds) => {
    const abs = Math.abs(seconds);
    return pad2(Math.floor(abs / 60)) + ':' + pad2(abs % 60);
};

function variableDefinitions() {
    const defs = {
        time: { name: 'Main Timer - Current Time (String)' },
        raw_seconds: { name: 'Main Timer - Raw Time in Seconds' },
        over_time: { name: 'Main Timer - Over Time (+MM:SS)' },
        mode: { name: 'Main Timer - Current Mode' },
        hours: { name: 'Main Timer - Hours (HH)' },
        minutes: { name: 'Main Timer - Minutes (MM)' },
        seconds: { name: 'Main Timer - Seconds (SS)' },
        sign: { name: 'Main Timer - Sign (- when overtime)' },
        main_state: { name: 'Main Timer - State (off, idle, normal, warning, danger, expired)' },
        main_name: { name: 'Main Timer - Name' },
        t2_time: { name: 'Second Timer - Current Time (String)' },
        t2_raw_seconds: { name: 'Second Timer - Raw Time in Seconds' },
        t2_over_time: { name: 'Second Timer - Over Time (+MM:SS)' },
        t2_mode: { name: 'Second Timer - Current Mode' },
        t2_sign: { name: 'Second Timer - Sign (- when overtime)' },
        t2_hours: { name: 'Second Timer - Hours (HH)' },
        t2_minutes: { name: 'Second Timer - Minutes (MM)' },
        t2_seconds: { name: 'Second Timer - Seconds (SS)' },
        t2_state: { name: 'Second Timer - State (off, idle, normal, warning, danger, expired)' },
        t2_enabled: { name: 'Second Timer - Switched on (true/false)' },
        t2_name: { name: 'Second Timer - Name' },
        msg_main: { name: 'Message on the Main Timer' },
        msg_t2: { name: 'Message on the Second Timer' },
        agenda_name: { name: 'Agenda Session Name' },
        agenda_time: { name: 'Agenda Time Left (MM:SS)' },
        agenda_total: { name: 'Agenda Session Total (MM:SS)' },
        sync_time: { name: 'External Sync - Time (HH:MM:SS)' },
        sync_hours: { name: 'External Sync - Hours (HH)' },
        sync_minutes: { name: 'External Sync - Minutes (MM)' },
        sync_seconds: { name: 'External Sync - Seconds (SS)' },
        sync_ms: { name: 'External Sync - Milliseconds (000)' },
        sync_source: { name: 'External Sync - Source Label' },
        sync_connected: { name: 'External Sync - Connected (true/false)' },
    };
    for (let i = 1; i <= SLOTS; i++) {
        defs['msg_' + i] = { name: 'Custom Message Slot ' + i };
        defs['msg_' + i + '_target'] = { name: 'Custom Message Slot ' + i + ' - Destination (A, B, A+B)' };
    }
    return defs;
}

function variableValues(status) {
    const { main, timer2, messages, sync, agenda } = status;
    const m = clockParts(main.raw);
    const t = clockParts(timer2 ? timer2.raw : 0);
    const syncSec = Math.floor(sync.ms / 1000);

    const values = {
        time: main.time,
        raw_seconds: main.raw,
        over_time: main.overTime,
        mode: main.mode,
        hours: m.hours,
        minutes: m.minutes,
        seconds: m.seconds,
        sign: m.sign,
        main_state: timerState(main),
        main_name: main.name || 'Main',
        t2_time: timer2 ? timer2.time : '00:00',
        t2_raw_seconds: timer2 ? timer2.raw : 0,
        t2_over_time: timer2 ? timer2.overTime : '',
        t2_mode: timer2 ? timer2.mode : '',
        t2_sign: t.sign,
        t2_hours: t.hours,
        t2_minutes: t.minutes,
        t2_seconds: t.seconds,
        t2_state: timerState(timer2),
        t2_enabled: timer2 && timer2.enabled ? 'true' : 'false',
        t2_name: (timer2 && timer2.name) || 'Second',
        msg_main: main.message,
        msg_t2: timer2 ? timer2.message : '',
        agenda_name: agenda.active ? agenda.name : '',
        agenda_time: mmss(agenda.timeLeft),
        agenda_total: mmss(agenda.total),
        sync_time: pad2(Math.floor(syncSec / 3600)) + ':' + pad2(Math.floor((syncSec % 3600) / 60)) + ':' + pad2(syncSec % 60),
        sync_hours: pad2(Math.floor(syncSec / 3600)),
        sync_minutes: pad2(Math.floor((syncSec % 3600) / 60)),
        sync_seconds: pad2(syncSec % 60),
        sync_ms: pad2(Math.floor((sync.ms % 1000) / 10)),
        sync_source: sync.source,
        sync_connected: sync.connected ? 'true' : 'false',
    };
    for (let i = 0; i < SLOTS; i++) {
        const msg = messages[i];
        values['msg_' + (i + 1)] = msg ? msg.text : EMPTY_SLOT;
        values['msg_' + (i + 1) + '_target'] = msg ? targetLetter(msg.target) : '';
    }
    return values;
}

module.exports = { variableDefinitions, variableValues, EMPTY_SLOT };
