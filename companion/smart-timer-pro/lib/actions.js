'use strict';

const { commandsFor } = require('./commands');

const TIMER_CHOICES = [
    { id: 'main', label: 'Main Timer (A)' },
    { id: 'timer2', label: 'Second Timer (B)' },
    { id: 'both', label: 'Both (A+B)' },
];

const timerOption = () => ({ type: 'dropdown', id: 'timer', label: 'Timer', default: 'main', choices: TIMER_CHOICES.map((c) => ({ ...c })) });

const secondsOption = (label, def) => ({ type: 'number', id: 'sec', label, default: def, min: -86400, max: 86400 });

// send(path) performs one API call (the client adds the PIN); getStatus() is the last normalized status
function buildActions({ send, getStatus }) {
    const define = (actionId, name, options) => ({
        name,
        options,
        callback: async (action) => {
            for (const path of commandsFor(actionId, action.options, getStatus())) {
                await send(path);
            }
        },
    });

    return {
        toggle_playback: define('toggle_playback', 'Toggle Start / Pause', [timerOption()]),
        start: define('start', 'Start Timer', [timerOption()]),
        pause: define('pause', 'Pause Timer', [timerOption()]),
        toggle_msg: define('toggle_msg', 'Toggle Message On/Off', [timerOption()]),
        hide_msg: define('hide_msg', 'Hide Message', [timerOption()]),
        trigger_msg: define('trigger_msg', 'Trigger Instant Message by Slot Number', [
            { type: 'number', id: 'slot', label: 'Slot Number (1-5)', default: 1, min: 1, max: 5, asInteger: true },
            {
                type: 'dropdown',
                id: 'destination',
                label: 'Show on',
                default: 'saved',
                choices: [
                    { id: 'saved', label: 'Where the message was saved to go' },
                    { id: 'main', label: 'Main Timer (A)' },
                    { id: 'timer2', label: 'Second Timer (B)' },
                    { id: 'both', label: 'Both (A+B)' },
                ],
            },
        ]),
        reset: define('reset', 'Reset Timer', [
            timerOption(),
            { ...secondsOption('Seconds (e.g. 600 for 10m)', 600), min: 0 },
        ]),
        reset_last: define('reset_last', 'Reset to Last Set Time', [timerOption()]),
        add: define('add', 'Add/Subtract Time', [
            timerOption(),
            secondsOption('Seconds to add (-60 to subtract 1 min)', 60),
        ]),
        set_mode: define('set_mode', 'Set Display Mode', [
            timerOption(),
            {
                type: 'dropdown',
                id: 'mode',
                label: 'Mode',
                default: 'countdown',
                choices: [
                    { id: 'countdown', label: 'Countdown' },
                    { id: 'countup', label: 'Count-Up' },
                    { id: 'timeofday', label: 'Time of Day' },
                    { id: 'logo', label: 'Idle / Logo' },
                    { id: 'agenda', label: 'Agenda (Main Timer only)' },
                ],
            },
        ]),
        set_indicator: define('set_indicator', 'Loading Bar / Semáforo', [
            {
                type: 'dropdown',
                id: 'type',
                label: 'Type',
                default: 'bar',
                choices: [
                    { id: 'bar', label: 'Loading Bar' },
                    { id: 'semaforo', label: 'Semáforo' },
                ],
            },
            {
                type: 'dropdown',
                id: 'action',
                label: 'Action',
                default: 'on',
                choices: [
                    { id: 'on', label: 'ON' },
                    { id: 'off', label: 'OFF' },
                ],
            },
        ]),
        undo: define('undo', 'Undo Last Change', []),
        agenda_start: define('agenda_start', 'Agenda - Start Session', [
            { type: 'number', id: 'index', label: 'Session Index (0 = first)', default: 0, min: 0, max: 99, asInteger: true },
        ]),
        agenda_next: define('agenda_next', 'Agenda - Next Session', []),
        agenda_stop: define('agenda_stop', 'Agenda - Stop Rundown', []),
        sync_start: define('sync_start', 'External Sync - Start', []),
        sync_pause: define('sync_pause', 'External Sync - Pause', []),
        sync_reset: define('sync_reset', 'External Sync - Reset', []),
        sync_follow: define('sync_follow', 'External Sync - Follow On/Off', [
            {
                type: 'dropdown',
                id: 'mode',
                label: 'Mode',
                default: 'toggle',
                choices: [
                    { id: 'toggle', label: 'Toggle' },
                    { id: 'on', label: 'Follow ON' },
                    { id: 'off', label: 'Follow OFF' },
                ],
            },
        ]),
        sync_now: define('sync_now', 'External Sync - Sync Now (grab cue time)', []),
    };
}

module.exports = { buildActions, TIMER_CHOICES };
