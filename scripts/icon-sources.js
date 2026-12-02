// Which artwork is used for each icon size. Shared by scripts/make-icon.js
// and the tests; must not require Electron.
//   master -> full icon (16-segment ring + colon), from 48px up
//   s32    -> simplified icon (8 chunky segments + colon), 32-47px
//   s16    -> ring only (8 segments, no colon), below 32px
//   white / dark -> single-colour versions (in-app header, documents)

const ICON_SOURCES = {
    master: 'assets/icon.svg',
    s32: 'assets/icon-32.svg',
    s16: 'assets/icon-16.svg',
    white: 'assets/icon-white.svg',
    dark: 'assets/icon-dark.svg',
};

const ICO_SIZES = [256, 128, 96, 64, 48, 32, 24, 16];
const ICNS_SIZES = [16, 32, 64, 128, 256, 512, 1024];

function sourceForSize(size) {
    if (size >= 48) return 'master';
    if (size >= 32) return 's32';
    return 's16';
}

module.exports = { ICON_SOURCES, ICO_SIZES, ICNS_SIZES, sourceForSize };
