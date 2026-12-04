// public/js/timer-view.js
// One normalized view per timer, shared by the output page and the monitor.
// Pure module: no DOM access. UMD: window.TimerView in browsers, module.exports in Node.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.TimerView = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // main-style settings name <- timer2 settings key
    var TIMER2_KEYS = {
        fontFamily: 'timer2FontFamily',
        captionFont: 'timer2CaptionFont',
        colorNormal: 'timer2ColorNormal',
        colorWarning: 'timer2ColorWarning',
        colorDanger: 'timer2ColorDanger',
        colorExpired: 'timer2ColorExpired',
        bgMode: 'timer2BgMode',
        bgColor: 'timer2BgColor',
        showHours: 'timer2ShowHours',
        showSeconds: 'timer2ShowSeconds',
        timerX: 'timer2X',
        timerY: 'timer2Y',
        timerSize: 'timer2Size',
        logoFit: 'timer2LogoFit',
        statusIndicator: 'timer2StatusIndicator',
        barX: 'timer2BarX',
        barY: 'timer2BarY',
        barWidth: 'timer2BarWidth',
        barHeight: 'timer2BarHeight',
        semaforoX: 'timer2SemaforoX',
        semaforoY: 'timer2SemaforoY',
        semaforoSize: 'timer2SemaforoSize',
        showClock: 'timer2ShowClock',
        clockX: 'timer2ClockX',
        clockY: 'timer2ClockY'
    };

    var NAME_KEYS = { main: 'mainTimerName', timer2: 'timer2Name' };
    var ENABLED_KEYS = { main: 'mainTimerEnabled', timer2: 'timer2Enabled', sync: 'syncEnabled' };

    function logoUrl(state, which) {
        var logo = state && state.logo;
        var version = logo ? logo[which] : 0;
        if (!version) return '';
        return '/api/logo/' + which + '?v=' + version;
    }

    function timerDisplayName(settings, which, fallback) {
        var key = NAME_KEYS[which];
        var raw = settings && key ? settings[key] : '';
        var name = typeof raw === 'string' ? raw.trim() : '';
        return name || fallback;
    }

    function timerEnabled(settings, which) {
        var key = ENABLED_KEYS[which];
        if (!settings || !key) return true;
        return settings[key] !== false;
    }

    function timer2Settings(settings) {
        var out = {};
        var k;
        for (k in settings) {
            if (Object.prototype.hasOwnProperty.call(settings, k)) out[k] = settings[k];
        }
        for (k in TIMER2_KEYS) {
            if (Object.prototype.hasOwnProperty.call(TIMER2_KEYS, k) &&
                settings && settings[TIMER2_KEYS[k]] !== undefined) {
                out[k] = settings[TIMER2_KEYS[k]];
            }
        }
        return out;
    }

    function timer2AlertLevel(t2) {
        if (t2.isRunning) return t2.alertLevel;
        if (t2.mode === 'countdown' && t2.timeLeft <= 0) return 'expired';
        return 'normal';
    }

    function timerView(state, which) {
        if (which === 'timer2') {
            var t2 = state.timer2 || {};
            var countup = t2.mode === 'countup';
            return {
                mode: t2.mode,
                activeTime: countup ? t2.countupTime : t2.timeLeft,
                initialTime: t2.initialTime,
                alertLevel: timer2AlertLevel(t2),
                isRunning: t2.isRunning,
                flashOn: false,
                message: t2.message,
                showMessage: t2.showMessage,
                logoUrl: logoUrl(state, 'timer2'),
                settings: timer2Settings(state.settings || {})
            };
        }
        return {
            mode: state.mode,
            activeTime: state.activeTime,
            initialTime: state.initialTime,
            alertLevel: state.alertLevel,
            isRunning: state.isRunning,
            flashOn: state.flashOn,
            message: state.message,
            showMessage: state.showMessage,
            logoUrl: logoUrl(state, 'main'),
            settings: state.settings,
            agendaTimeLeft: state.agendaTimeLeft,
            agendaName: state.agendaName,
            agendaTotal: state.agendaTotal,
            agendaActive: state.agendaActive
        };
    }

    return {
        timerView: timerView,
        logoUrl: logoUrl,
        timerDisplayName: timerDisplayName,
        timerEnabled: timerEnabled
    };
});
