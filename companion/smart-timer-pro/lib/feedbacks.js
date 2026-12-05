'use strict';

const { COLORS } = require('./colors');
const { timerState } = require('./status');
const { timerOf } = require('./commands');

const TIMER_ONLY = [
    { id: 'main', label: 'Main Timer (A)' },
    { id: 'timer2', label: 'Second Timer (B)' },
];
const TIMER_OR_BOTH = [...TIMER_ONLY, { id: 'both', label: 'Both (A+B)' }];

const timerOption = (choices) => ({ type: 'dropdown', id: 'timer', label: 'Timer', default: 'main', choices: choices.map((c) => ({ ...c })) });

// the colours the v4.0.0 "Auto-Color Timer Button" used
const LEGACY = { RUNNING: 0x10b981, WARNING: 0xf59e0b, EXPIRED: 0xef4444 };

function buildFeedbacks({ getStatus }) {
    const timerOfStatus = (options) => {
        const s = getStatus();
        return timerOf(options) === 'timer2' ? s.timer2 : s.main;
    };

    const stateFeedback = (name, state, color) => ({
        type: 'boolean',
        name,
        description: `The timer is ${state}`,
        options: [timerOption(TIMER_ONLY)],
        defaultStyle: { bgcolor: color, color: COLORS.WHITE },
        callback: (feedback) => timerState(timerOfStatus(feedback.options)) === state,
    });

    // the quick message in slot N (1-5) is the text on screen
    const messageIsLive = (timerStatus, slotText) => {
        if (!timerStatus || !timerStatus.showMessage) return false;
        return slotText === null || timerStatus.message === slotText;
    };

    return {
        timer_running: stateFeedback('Timer is running', 'normal', COLORS.RUNNING),
        timer_warning: stateFeedback('Timer in warning', 'warning', COLORS.WARNING),
        timer_danger: stateFeedback('Timer in danger', 'danger', COLORS.DANGER),
        timer_expired: stateFeedback('Timer expired', 'expired', COLORS.EXPIRED),
        timer_disabled: stateFeedback('Timer is switched off', 'off', COLORS.OFF),
        message_live: {
            type: 'boolean',
            name: 'A message is on screen',
            description: 'A message is showing on the timer (optionally: this quick message slot)',
            options: [
                timerOption(TIMER_OR_BOTH),
                { type: 'number', id: 'slot', label: 'Quick message slot (0 = any message)', default: 0, min: 0, max: 5, asInteger: true },
            ],
            defaultStyle: { bgcolor: COLORS.MESSAGE, color: COLORS.WHITE },
            callback: (feedback) => {
                const s = getStatus();
                const slot = Number(feedback.options.slot) || 0;
                let slotText = null;
                if (slot > 0) {
                    const msg = s.messages[slot - 1];
                    if (!msg) return false;
                    slotText = msg.text;
                }
                const timer = timerOf(feedback.options);
                const targets = timer === 'both' ? [s.main, s.timer2] : [timer === 'timer2' ? s.timer2 : s.main];
                return targets.every((t) => messageIsLive(t, slotText));
            },
        },
        sync_follow_state: {
            type: 'boolean',
            name: 'External Sync - Follow ON Background',
            description: 'External sync follow mode is active',
            options: [],
            defaultStyle: { bgcolor: COLORS.MESSAGE, color: COLORS.WHITE },
            callback: () => !!getStatus().sync.following,
        },
        sync_connected_state: {
            type: 'boolean',
            name: 'External Sync - Signal Lost Background',
            description: 'External sync connection lost (red = NO SIGNAL)',
            options: [],
            defaultStyle: { bgcolor: COLORS.EXPIRED, color: COLORS.WHITE },
            callback: () => !getStatus().sync.connected,
        },
        // kept from v4.0.0 so saved buttons keep working; new buttons use the state feedbacks above
        msg_state: {
            type: 'boolean',
            name: 'Message Active Background',
            description: 'A message is active on the timer screen',
            options: [timerOption(TIMER_ONLY)],
            defaultStyle: { bgcolor: COLORS.MESSAGE, color: COLORS.WHITE },
            callback: (feedback) => messageIsLive(timerOfStatus(feedback.options), null),
        },
        timer_state: {
            type: 'advanced',
            name: 'Auto-Color Timer Button',
            description: 'Timer State Colors (green = running, orange = warning, red = expired)',
            options: [timerOption(TIMER_ONLY)],
            affectedProperties: ['bgcolor', 'color'],
            callback: (feedback) => {
                const t = timerOfStatus(feedback.options);
                if (!t || t.mode !== 'countdown') return {};
                if (!t.running && t.raw > 0) return {};
                if (t.raw <= 0) return { bgcolor: LEGACY.EXPIRED, color: COLORS.WHITE };
                if (t.raw <= 120) return { bgcolor: LEGACY.WARNING, color: COLORS.WHITE };
                return { bgcolor: LEGACY.RUNNING, color: COLORS.WHITE };
            },
        },
    };
}

module.exports = { buildFeedbacks };
