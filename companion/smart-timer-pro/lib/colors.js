'use strict';

// Packed RGB numbers (what Companion's `combineRgb` returns), from the design of the module.
const COLORS = {
    A: 0x6fa5f2, // Timer A (Main) identity
    B: 0xb79bf0, // Timer B (Second) identity
    SYNC: 0x5fcfc4, // External Sync identity
    FRAME: 0x15181c, // button face
    WHITE: 0xffffff,
    RUNNING: 0x5ad39a,
    WARNING: 0xf2c063,
    DANGER: 0xf28b3c,
    EXPIRED: 0xff6b63,
    MESSAGE: 0x5e9bef, // a message is live
    OFF: 0x6e6a64, // timer switched off
};

const TIMER_COLOR = { main: COLORS.A, timer2: COLORS.B, sync: COLORS.SYNC };

module.exports = { COLORS, TIMER_COLOR };
