// tests/timer-view.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');

const TV = require('../public/js/timer-view.js');

const MAP = {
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

function makeSettings() {
    var s = { warningThreshold: 60, dangerThreshold: 30, flashTimes: 5 };
    // distinct value per main-style key and per timer2 key
    Object.keys(MAP).forEach(function (main, i) {
        s[main] = 'main-' + main;
        s[MAP[main]] = 'timer2-' + i + '-' + main;
    });
    return s;
}

function makeState(over) {
    var st = {
        mode: 'countdown', timeLeft: 120, initialTime: 300, countupTime: 7, isRunning: true,
        message: 'main msg', showMessage: true, alertLevel: 'warning', activeTime: 120,
        flashOn: true, logo: { main: 3, timer2: 0 },
        agendaTimeLeft: 42, agendaName: 'Item', agendaTotal: 900, agendaActive: true,
        settings: makeSettings(),
        timer2: {
            mode: 'countdown', timeLeft: 50, initialTime: 200, countupTime: 9, isRunning: false,
            alertLevel: 'danger', message: 't2 msg', showMessage: false
        }
    };
    if (over) Object.keys(over).forEach(function (k) { st[k] = over[k]; });
    return st;
}

test('main view is the state itself plus the logo URL', function () {
    var st = makeState();
    var v = TV.timerView(st, 'main');
    ['mode', 'activeTime', 'initialTime', 'alertLevel', 'isRunning', 'flashOn', 'message', 'showMessage',
        'agendaTimeLeft', 'agendaName', 'agendaTotal', 'agendaActive'].forEach(function (k) {
        assert.deepEqual(v[k], st[k], k);
    });
    assert.deepEqual(v.settings, st.settings);
    assert.equal(v.logoUrl, '/api/logo/main?v=3');
    assert.notEqual(v, st);
});

test('timer2 view maps every timer2 key to the main-style name', function () {
    var st = makeState();
    var v = TV.timerView(st, 'timer2');
    Object.keys(MAP).forEach(function (main) {
        assert.equal(v.settings[main], st.settings[MAP[main]], main);
        assert.notEqual(v.settings[main], st.settings[main], main + ' must not stay the main value');
    });
    assert.equal(v.settings.statusIndicator, st.settings.timer2StatusIndicator);
    assert.equal(v.settings.bgMode, st.settings.timer2BgMode);
    assert.equal(v.settings.warningThreshold, 60);
    assert.equal(v.settings.dangerThreshold, 30);
    assert.equal(v.settings.flashTimes, 5);
    assert.equal(v.initialTime, 200);
    assert.equal(v.mode, 'countdown');
    assert.equal(v.flashOn, false);
    assert.equal(v.logoUrl, '');
});

test('timer2 alert level while stopped follows the strip rule', function () {
    function view(over) {
        var st = makeState();
        Object.keys(over).forEach(function (k) { st.timer2[k] = over[k]; });
        return TV.timerView(st, 'timer2');
    }
    assert.equal(view({ isRunning: false, timeLeft: 0 }).alertLevel, 'expired');
    assert.equal(view({ isRunning: false, timeLeft: 10 }).alertLevel, 'normal');
    assert.equal(view({ isRunning: false, timeLeft: 0, mode: 'countup' }).alertLevel, 'normal');
    assert.equal(view({ isRunning: true, timeLeft: 10, alertLevel: 'danger' }).alertLevel, 'danger');
});

test('timer2 activeTime is countupTime in count-up and timeLeft otherwise', function () {
    var st = makeState();
    st.timer2.mode = 'countup';
    assert.equal(TV.timerView(st, 'timer2').activeTime, 9);
    st.timer2.mode = 'countdown';
    assert.equal(TV.timerView(st, 'timer2').activeTime, 50);
    st.timer2.mode = 'timeofday';
    assert.equal(TV.timerView(st, 'timer2').activeTime, 50);
});

test('timer2 messages come from state.timer2, not from the main', function () {
    var st = makeState();
    var v = TV.timerView(st, 'timer2');
    assert.equal(v.message, 't2 msg');
    assert.equal(v.showMessage, false);
    var m = TV.timerView(st, 'main');
    assert.equal(m.message, 'main msg');
    assert.equal(m.showMessage, true);
});

test('logoUrl is empty without a version and carries the version otherwise', function () {
    assert.equal(TV.logoUrl({ logo: { main: 0, timer2: 5 } }, 'main'), '');
    assert.equal(TV.logoUrl({ logo: { main: 0, timer2: 5 } }, 'timer2'), '/api/logo/timer2?v=5');
    assert.equal(TV.logoUrl({ logo: {} }, 'main'), '');
    assert.equal(TV.logoUrl({}, 'main'), '');
    assert.equal(TV.logoUrl(null, 'main'), '');
});

test('timerDisplayName trims and falls back', function () {
    assert.equal(TV.timerDisplayName({ mainTimerName: '  Palco  ' }, 'main', 'Principal'), 'Palco');
    assert.equal(TV.timerDisplayName({ mainTimerName: '   ' }, 'main', 'Principal'), 'Principal');
    assert.equal(TV.timerDisplayName({}, 'timer2', 'Timer 2'), 'Timer 2');
    assert.equal(TV.timerDisplayName({ timer2Name: ' Sala ' }, 'timer2', 'Timer 2'), 'Sala');
    assert.equal(TV.timerDisplayName(null, 'main', 'X'), 'X');
});

test('timerEnabled defaults to true', function () {
    assert.equal(TV.timerEnabled({}, 'main'), true);
    assert.equal(TV.timerEnabled({}, 'timer2'), true);
    assert.equal(TV.timerEnabled({}, 'sync'), true);
    assert.equal(TV.timerEnabled(null, 'main'), true);
    assert.equal(TV.timerEnabled({ mainTimerEnabled: false }, 'main'), false);
    assert.equal(TV.timerEnabled({ timer2Enabled: false }, 'timer2'), false);
    assert.equal(TV.timerEnabled({ syncEnabled: false }, 'sync'), false);
    assert.equal(TV.timerEnabled({ mainTimerEnabled: false }, 'timer2'), true);
});

test('timerView does not mutate the state it is given', function () {
    var st = makeState();
    var snapshot = JSON.stringify(st);
    TV.timerView(st, 'main');
    TV.timerView(st, 'timer2');
    assert.equal(JSON.stringify(st), snapshot);
});
