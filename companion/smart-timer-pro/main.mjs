// Smart Timer Pro - Bitfocus Companion module (Companion 5.0 or later, module API 2.x).
// All the logic lives in ./lib; this file only connects it to Companion.
import { InstanceBase, InstanceStatus, Regex } from '@companion-module/base';
import { buildActions } from './lib/actions.js';
import { createClient } from './lib/client.js';
import { buildFeedbacks } from './lib/feedbacks.js';
import { buildPresets } from './lib/presets.js';
import { normalizeStatus } from './lib/status.js';
import { UpgradeScripts } from './lib/upgrades.js';
import { variableDefinitions, variableValues } from './lib/variables.js';

const POLL_MS = 300;

// every feedback that depends on the timer state: re-checked when the status changes
const STATE_FEEDBACKS = [
    'timer_running', 'timer_warning', 'timer_danger', 'timer_expired', 'timer_disabled',
    'message_live', 'msg_state', 'timer_state', 'sync_follow_state', 'sync_connected_state',
];

export default class SmartTimerProInstance extends InstanceBase {
    constructor(internal) {
        super(internal);
        this.config = {};
        this.status = normalizeStatus(null);
        this.lastPayload = '';
        this.lastValues = {};
        this.lastStatusKey = '';
        this.authFailed = false;
        this.pollTimer = null;
        this.polling = false;
        // the connection settings are read on every call: a change applies at once
        this.client = createClient({ getConfig: () => this.config });
    }

    async init(config) {
        this.config = config || {};
        this.setVariableDefinitions(variableDefinitions());
        this.setActionDefinitions(buildActions({ send: (path) => this.send(path), getStatus: () => this.status }));
        this.setFeedbackDefinitions(buildFeedbacks({ getStatus: () => this.status }));
        const { structure, presets } = buildPresets();
        this.setPresetDefinitions(structure, presets);
        this.publish();
        this.startPolling();
    }

    async destroy() {
        this.stopPolling();
    }

    async configUpdated(config) {
        this.config = config || {};
        this.authFailed = false;
        this.startPolling();
    }

    getConfigFields() {
        return [
            {
                type: 'static-text',
                id: 'requirements',
                label: 'Requirements',
                value: 'This module needs Bitfocus Companion 5.0 or later and Smart Timer Pro 4.0 or later (Smart Timer Pro 4.1 for the Second Timer and the message destinations).',
                width: 12,
            },
            {
                type: 'textinput',
                id: 'host',
                label: 'Smart Timer Pro IP address (e.g. 192.168.1.50)',
                width: 8,
                regex: Regex.IP,
            },
            {
                type: 'textinput',
                id: 'port',
                label: 'Port (default: 3000)',
                width: 4,
                default: '3000',
                regex: Regex.PORT,
            },
            {
                type: 'textinput',
                id: 'pin',
                label: 'PIN (only if one is set in the app)',
                width: 4,
                default: '',
            },
        ];
    }

    startPolling() {
        this.stopPolling();
        this.setConnectionStatus(null);
        this.poll();
        this.pollTimer = setInterval(() => this.poll(), POLL_MS);
    }

    stopPolling() {
        if (this.pollTimer) clearInterval(this.pollTimer);
        this.pollTimer = null;
    }

    async poll() {
        if (this.polling) return;
        this.polling = true;
        try {
            const result = await this.client.getStatus();
            this.setConnectionStatus(result);
            if (!result.ok) return;
            const payload = JSON.stringify(result.data);
            if (payload === this.lastPayload) return;
            this.lastPayload = payload;
            this.status = normalizeStatus(result.data);
            this.publish();
        } finally {
            this.polling = false;
        }
    }

    // variables (only the ones that changed) and feedbacks follow the status
    publish() {
        const values = variableValues(this.status);
        const changed = {};
        for (const [id, value] of Object.entries(values)) {
            if (this.lastValues[id] !== value) changed[id] = value;
        }
        this.lastValues = values;
        if (Object.keys(changed).length) this.setVariableValues(changed);
        this.checkFeedbacks(...STATE_FEEDBACKS);
    }

    async send(path) {
        const result = await this.client.send(path);
        if (result.ok) {
            this.authFailed = false;
        } else if (result.reason === 'auth') {
            this.authFailed = true;
            this.setConnectionStatus({ ok: true });
        }
        return result;
    }

    // result: what the last status poll returned (null = starting up)
    setConnectionStatus(result) {
        let key;
        let message = null;
        let status;
        if (result === null) {
            status = InstanceStatus.Connecting;
            key = 'connecting';
        } else if (!result.ok && result.reason === 'noconfig') {
            status = InstanceStatus.BadConfig;
            message = 'Set the IP address of Smart Timer Pro';
            key = 'noconfig';
        } else if (!result.ok) {
            status = InstanceStatus.ConnectionFailure;
            message = 'Cannot connect to Smart Timer Pro';
            key = 'down';
        } else if (this.authFailed) {
            status = InstanceStatus.AuthenticationFailure;
            message = 'Wrong PIN: Smart Timer Pro refused the command';
            key = 'auth';
        } else {
            status = InstanceStatus.Ok;
            key = 'ok';
        }
        if (key === this.lastStatusKey) return;
        this.lastStatusKey = key;
        this.updateStatus(status, message);
    }
}

export { UpgradeScripts };
