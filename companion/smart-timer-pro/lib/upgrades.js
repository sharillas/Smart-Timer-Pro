'use strict';

// Buttons saved by the v4.0.0 module have actions and feedbacks without the Timer option. They keep
// doing what they did: act on the Main Timer. The one exception is "Hide Message", which in v4.0.0
// sent no target and so cleared every timer: it keeps clearing both.

const fixed = (value) => ({ isExpression: false, value });

const TIMER_ACTIONS = ['toggle_playback', 'start', 'pause', 'reset', 'reset_last', 'add', 'set_mode', 'toggle_msg', 'hide_msg'];
const TIMER_FEEDBACKS = ['timer_state', 'msg_state'];

function addTimerToActions(actions) {
    return actions.map((a) => {
        if (TIMER_ACTIONS.includes(a.actionId) && a.options.timer === undefined) {
            return { ...a, options: { ...a.options, timer: fixed(a.actionId === 'hide_msg' ? 'both' : 'main') } };
        }
        if (a.actionId === 'trigger_msg' && a.options.destination === undefined) {
            return { ...a, options: { ...a.options, destination: fixed('saved') } };
        }
        return a;
    });
}

function addTimerToFeedbacks(feedbacks) {
    return feedbacks.map((f) => {
        if (TIMER_FEEDBACKS.includes(f.feedbackId) && f.options.timer === undefined) {
            return { ...f, options: { ...f.options, timer: fixed('main') } };
        }
        return f;
    });
}

const UpgradeScripts = [
    function addTheTimerOption(_context, props) {
        return {
            updatedConfig: null,
            updatedActions: addTimerToActions(props.actions),
            updatedFeedbacks: addTimerToFeedbacks(props.feedbacks),
        };
    },
];

module.exports = { UpgradeScripts, TIMER_ACTIONS, TIMER_FEEDBACKS };
