'use strict';

const ICONS = require('../icons');
const { COLORS } = require('./colors');

// Everything that decides how a button looks, in one place, so the tuning after the first look at
// real 72x72 buttons (Stream Deck, web emulator) touches only this object.
// Positions and sizes are percentages of the button; the border width and corner radius are pixels.
const LAYOUT = {
    cornerRadius: 10,
    borderWidth: 6,
    // all three boxes stay inside the border (6 px of 72 is 8.3%), so nothing is drawn over it
    icon: { x: 28, y: 10, width: 44, height: 38 },
    label: { x: 10, y: 50, width: 80, height: 40 },
    display: { x: 10, y: 12, width: 80, height: 76 },
    font: { label: 14, small: 11, display: 26 },
};

const frame = (accent) => ({
    type: 'box',
    id: 'frame',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    color: COLORS.FRAME,
    cornerRadius: LAYOUT.cornerRadius,
    borderWidth: LAYOUT.borderWidth,
    borderColor: accent,
    borderPosition: 'inside',
});

const iconElement = (name) => ({
    type: 'image',
    id: 'icon',
    ...LAYOUT.icon,
    base64Image: ICONS[name],
    fillMode: 'fit',
    halign: 'center',
    valign: 'center',
});

const labelElement = (text, { display = false, size } = {}) => ({
    type: 'text',
    id: 'label',
    ...(display ? LAYOUT.display : LAYOUT.label),
    text,
    fontsize: size || (display ? LAYOUT.font.display : LAYOUT.font.label),
    fontsizeAllowShrink: true,
    color: COLORS.WHITE,
    halign: 'center',
    valign: 'center',
});

// a feedback that recolours the border of the frame
const border = (feedbackId, options, colour) => ({
    feedbackId,
    options,
    styleOverrides: [{ elementId: 'frame', elementProperty: 'borderColor', override: colour }],
});

// running -> warning -> danger -> expired -> off: a later state wins when several are true
const stateLadder = (timer) => [
    border('timer_running', { timer }, COLORS.RUNNING),
    border('timer_warning', { timer }, COLORS.WARNING),
    border('timer_danger', { timer }, COLORS.DANGER),
    border('timer_expired', { timer }, COLORS.EXPIRED),
    border('timer_disabled', { timer }, COLORS.OFF),
];

const act = (actionId, options = {}) => ({ actionId, options });

// a preset: `action` is null for a display-only button (no icon, a large label)
function button({ name, keywords, accent, icon, text, size, action, feedbacks }) {
    const display = !action;
    const elements = [frame(accent)];
    if (!display) elements.push(iconElement(icon));
    elements.push(labelElement(text, { display, size }));
    return {
        type: 'layered',
        name,
        keywords,
        elements,
        steps: display ? [] : [{ down: [action], up: [] }],
        feedbacks: feedbacks || [],
    };
}

const QUICK_TIMES = [
    { sec: 60, label: '1 MIN' },
    { sec: 300, label: '5 MIN' },
    { sec: 600, label: '10 MIN' },
    { sec: 900, label: '15 MIN' },
    { sec: 1800, label: '30 MIN' },
    { sec: 3600, label: '60 MIN' },
];

const MODES = [
    { id: 'countdown', label: 'COUNTDOWN', icon: 'timer' },
    { id: 'countup', label: 'COUNT UP', icon: 'trending_up' },
    { id: 'timeofday', label: 'CLOCK', icon: 'schedule' },
    { id: 'logo', label: 'LOGO', icon: 'image' },
];

const INDICATORS = [
    { id: 'bar_on', label: 'BAR ON', icon: 'linear_scale', type: 'bar', action: 'on' },
    { id: 'bar_off', label: 'BAR OFF', icon: 'linear_scale', type: 'bar', action: 'off' },
    { id: 'semaforo_on', label: 'SEMAFORO ON', icon: 'traffic', type: 'semaforo', action: 'on' },
    { id: 'semaforo_off', label: 'SEMAFORO OFF', icon: 'traffic', type: 'semaforo', action: 'off' },
];

const v = (id) => `$(smart-timer-pro:${id})`;

// the buttons of one timer; `family` is 'a' (Main Timer) or 'b' (Second Timer)
function timerFamily(family, presets) {
    const isA = family === 'a';
    const timer = isA ? 'main' : 'timer2';
    const accent = isA ? COLORS.A : COLORS.B;
    const tag = isA ? 'Timer A' : 'Timer B';
    const keywords = [isA ? 'main' : 'second', isA ? 'a' : 'b', 'timer'];
    const clock = isA ? 'time' : 't2_time';
    const pre = isA ? '' : 't2_';
    const ladder = stateLadder(timer);
    const add = (suffix, spec) => {
        presets[`${family}_${suffix}`] = button({ accent, keywords, feedbacks: ladder, ...spec, name: `${tag} - ${spec.name}` });
    };

    add('toggle', { name: 'Start / Pause (shows the time)', icon: 'timer', text: v(clock), size: 18, action: act('toggle_playback', { timer }) });
    add('start', { name: 'Start', icon: 'play_circle_filled', text: 'START', action: act('start', { timer }) });
    add('pause', { name: 'Pause', icon: 'stop', text: 'PAUSE', action: act('pause', { timer }) });
    add('reset', { name: 'Reset to last set time', icon: 'refresh', text: 'RESET', action: act('reset_last', { timer }) });
    add('sub_min', { name: '-1 Minute', icon: 'remove_circle_outline', text: '-1 MIN', action: act('add', { timer, sec: -60 }) });
    add('add_min', { name: '+1 Minute', icon: 'add_circle_outline', text: '+1 MIN', action: act('add', { timer, sec: 60 }) });
    QUICK_TIMES.forEach((t) => {
        add(`t${t.sec}`, { name: `Reset to ${t.label.toLowerCase()}`, icon: 'av_timer', text: t.label, action: act('reset', { timer, sec: t.sec }) });
    });
    MODES.forEach((m) => {
        add(`mode_${m.id}`, { name: `${m.label} mode`, icon: m.icon, text: m.label, size: LAYOUT.font.small, action: act('set_mode', { timer, mode: m.id }) });
    });
    add('hours', { name: 'Hours (HH)', text: `${v(pre + 'sign')}${v(pre + 'hours')}` });
    add('minutes', { name: 'Minutes (MM)', text: v(pre + 'minutes') });
    add('seconds', { name: 'Seconds (SS)', text: v(pre + 'seconds') });

    if (isA) {
        add('mode_agenda', { name: 'AGENDA mode', icon: 'event_note', text: 'AGENDA', size: LAYOUT.font.small, action: act('set_mode', { timer, mode: 'agenda' }) });
        INDICATORS.forEach((i) => {
            add(i.id, { name: i.label, icon: i.icon, text: i.label, size: LAYOUT.font.small, action: act('set_indicator', { type: i.type, action: i.action }) });
        });
        add('undo', { name: 'Undo last change', icon: 'undo', text: 'UNDO', action: act('undo') });
    }
}

function buildPresets() {
    const presets = {};

    timerFamily('a', presets);
    timerFamily('b', presets);

    // both timers at once
    const both = (id, name, icon, text, action) => {
        presets[id] = button({ name: `A + B - ${name}`, keywords: ['both', 'a', 'b', 'timer'], accent: COLORS.WHITE, icon, text, action });
    };
    both('both_start', 'Start both', 'play_circle_filled', 'START A+B', act('start', { timer: 'both' }));
    both('both_pause', 'Pause both', 'stop', 'PAUSE A+B', act('pause', { timer: 'both' }));
    both('both_reset', 'Reset both', 'refresh', 'RESET A+B', act('reset_last', { timer: 'both' }));

    // messages: the border turns blue while the message is on screen
    const message = (id, name, text, action, accent, feedbacks) => {
        presets[id] = button({ name: `Messages - ${name}`, keywords: ['message', 'msg'], accent, icon: 'chat', text, action, feedbacks });
    };
    message('msg_hide_all', 'Hide all messages', 'HIDE', act('hide_msg', { timer: 'both' }), COLORS.WHITE);
    message('msg_toggle_a', 'Toggle message on Timer A', 'MSG A', act('toggle_msg', { timer: 'main' }), COLORS.WHITE,
        [border('message_live', { timer: 'main', slot: 0 }, COLORS.MESSAGE)]);
    message('msg_toggle_b', 'Toggle message on Timer B', 'MSG B', act('toggle_msg', { timer: 'timer2' }), COLORS.WHITE,
        [border('message_live', { timer: 'timer2', slot: 0 }, COLORS.MESSAGE)]);
    message('msg_toggle_ab', 'Toggle message on A + B', 'MSG A+B', act('toggle_msg', { timer: 'both' }), COLORS.WHITE,
        [border('message_live', { timer: 'both', slot: 0 }, COLORS.MESSAGE)]);
    for (let n = 1; n <= 5; n++) {
        message(`msg_slot_${n}`, `Quick message ${n}`, `[${n}] ${v('msg_' + n)}\n${v(`msg_${n}_target`)}`,
            act('trigger_msg', { slot: n, destination: 'saved' }), COLORS.WHITE, [
                border('message_live', { timer: 'main', slot: n }, COLORS.MESSAGE),
                border('message_live', { timer: 'timer2', slot: n }, COLORS.MESSAGE),
            ]);
    }

    // External Sync: teal border; red while the signal is lost
    const lost = border('sync_connected_state', {}, COLORS.EXPIRED);
    const sync = (id, name, icon, text, action, feedbacks = []) => {
        presets[id] = button({ name: `External Sync - ${name}`, keywords: ['sync', 'external', 'osc'], accent: COLORS.SYNC, icon, text, size: 12, action, feedbacks: [...feedbacks, lost] });
    };
    sync('sync_follow', 'Follow toggle', 'trending_up', 'FOLLOW', act('sync_follow', { mode: 'toggle' }), [border('sync_follow_state', {}, COLORS.MESSAGE)]);
    sync('sync_now', 'Sync now', 'refresh', 'SYNC NOW', act('sync_now'));
    sync('sync_start', 'Start', 'play_circle_filled', 'START', act('sync_start'));
    sync('sync_pause', 'Pause', 'stop', 'PAUSE', act('sync_pause'));
    sync('sync_reset', 'Reset', 'av_timer', 'RESET', act('sync_reset'));
    [['hours', 'Hours (HH)'], ['minutes', 'Minutes (MM)'], ['seconds', 'Seconds (SS)'], ['ms', 'Milliseconds (000)']].forEach(([part, name]) => {
        presets[`sync_display_${part}`] = button({ name: `External Sync - ${name}`, keywords: ['sync', 'external'], accent: COLORS.SYNC, text: v(`sync_${part}`), feedbacks: [lost] });
    });

    // Agenda
    const agenda = (id, name, icon, text, action) => {
        presets[id] = button({ name: `Agenda - ${name}`, keywords: ['agenda', 'rundown'], accent: COLORS.A, icon, text, size: 12, action });
    };
    agenda('agenda_start', 'Start session', 'event_note', 'AGENDA START', act('agenda_start', { index: 0 }));
    agenda('agenda_next', 'Next session', 'skip_next', 'NEXT', act('agenda_next'));
    agenda('agenda_stop', 'Stop rundown', 'stop', 'AGENDA STOP', act('agenda_stop'));
    presets.agenda_display = button({ name: 'Agenda - Time left and session name', keywords: ['agenda'], accent: COLORS.A, text: `${v('agenda_time')}\n${v('agenda_name')}`, size: 16 });

    return { structure: buildStructure(), presets };
}

const group = (id, name, presets) => ({ id, type: 'simple', name, presets });

function timerGroups(family, label) {
    const ids = (...suffixes) => suffixes.map((s) => `${family}_${s}`);
    return [
        group(`${family}_controls`, `${label} - Controls`, ids('toggle', 'start', 'pause', 'reset')),
        group(`${family}_times`, `${label} - Quick times`, ids('t60', 't300', 't600', 't900', 't1800', 't3600')),
        group(`${family}_adjust`, `${label} - Adjust`, family === 'a' ? ids('sub_min', 'add_min', 'undo') : ids('sub_min', 'add_min')),
        group(`${family}_modes`, `${label} - Display modes`, family === 'a'
            ? ids('mode_countdown', 'mode_countup', 'mode_timeofday', 'mode_logo', 'mode_agenda')
            : ids('mode_countdown', 'mode_countup', 'mode_timeofday', 'mode_logo')),
    ];
}

function buildStructure() {
    return [
        {
            id: 'timer_a',
            name: 'Timer A (Main)',
            description: 'The Main Timer: blue border, green while running, yellow in warning, orange in danger, red when expired',
            definitions: [
                ...timerGroups('a', 'Timer A'),
                group('a_indicators', 'Timer A - Status indicators', ['a_bar_on', 'a_bar_off', 'a_semaforo_on', 'a_semaforo_off']),
            ],
        },
        {
            id: 'timer_b',
            name: 'Timer B (Second)',
            description: 'The Second Timer: violet border, same states as Timer A',
            definitions: timerGroups('b', 'Timer B'),
        },
        {
            id: 'both',
            name: 'A + B',
            description: 'Start, pause or reset both timers with one button',
            definitions: [group('both_controls', 'A + B - Controls', ['both_start', 'both_pause', 'both_reset'])],
        },
        {
            id: 'messages',
            name: 'Messages',
            description: 'Show and hide messages; the border turns blue while a message is on screen',
            definitions: [
                group('msg_controls', 'Messages - Show / hide', ['msg_hide_all', 'msg_toggle_a', 'msg_toggle_b', 'msg_toggle_ab']),
                group('msg_slots', 'Messages - Quick messages', ['msg_slot_1', 'msg_slot_2', 'msg_slot_3', 'msg_slot_4', 'msg_slot_5']),
            ],
        },
        {
            id: 'sync',
            name: 'External Sync',
            description: 'Follow a time from another program (OSC); the border turns red when the signal is lost',
            definitions: [
                group('sync_controls', 'External Sync - Controls', ['sync_follow', 'sync_now', 'sync_start', 'sync_pause', 'sync_reset']),
                group('sync_clock', 'External Sync - Clock', ['sync_display_hours', 'sync_display_minutes', 'sync_display_seconds', 'sync_display_ms']),
            ],
        },
        {
            id: 'agenda',
            name: 'Agenda',
            description: 'Run the agenda (rundown)',
            definitions: [group('agenda_controls', 'Agenda - Controls', ['agenda_start', 'agenda_next', 'agenda_stop', 'agenda_display'])],
        },
        {
            id: 'displays',
            name: 'Displays',
            description: 'Hours, minutes and seconds as separate buttons',
            definitions: [
                group('displays_a', 'Timer A - Hours, minutes, seconds', ['a_hours', 'a_minutes', 'a_seconds']),
                group('displays_b', 'Timer B - Hours, minutes, seconds', ['b_hours', 'b_minutes', 'b_seconds']),
            ],
        },
    ];
}

module.exports = { buildPresets, LAYOUT };
