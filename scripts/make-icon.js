// Generates the app icons from the vector sources in assets/ (see
// scripts/icon-sources.js for which artwork is used at each size):
//   assets/icon.svg       -> full icon, 48px and up
//   assets/icon-32.svg    -> simplified icon, 32-47px
//   assets/icon-16.svg    -> ring only, below 32px
//   assets/icon-white.svg, assets/icon-dark.svg -> single-colour versions,
//                            kept as sources (not used by the app itself)
// Outputs: assets/icon.png (windows), assets/tray.png + @1.5x + @2x
// (notification area),
// assets/icon.ico (installer/exe/shortcuts), assets/icon.icns (macOS),
// public/images/logo.png and public/favicon-16.png + public/favicon-32.png.
// Rendering: each SVG is rasterized once at 1024px and every target size is
// downscaled with the Electron high-quality resampler (Lanczos).
// Run with:  npm run icon

const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { ICON_SOURCES, ICO_SIZES, ICNS_SIZES, sourceForSize } = require('./icon-sources.js');

const ROOT = path.join(__dirname, '..');
const readSvg = (key) => fs.readFileSync(path.join(ROOT, ICON_SOURCES[key]), 'utf8');

const SUPERSAMPLE = 1024;
const TMP_HTML = path.join(os.tmpdir(), 'stp-icon-render.html');

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

let sharedWin = null;

async function rasterizeLarge(svg) {
    const html =
        '<!doctype html><html><head><style>html,body{margin:0;padding:0;background:transparent;width:100%;height:100%;overflow:hidden}</style></head>' +
        '<body>' + svg + '</body></html>';
    fs.writeFileSync(TMP_HTML, html);
    if (!sharedWin) {
        sharedWin = new BrowserWindow({
            width: SUPERSAMPLE,
            height: SUPERSAMPLE,
            show: false,
            frame: false,
            transparent: true,
            webPreferences: { offscreen: true, backgroundThrottling: false },
        });
    } else {
        sharedWin.setSize(SUPERSAMPLE, SUPERSAMPLE);
    }
    await sharedWin.loadFile(TMP_HTML);
    await wait(700);
    const img = await sharedWin.webContents.capturePage({ x: 0, y: 0, width: SUPERSAMPLE, height: SUPERSAMPLE });
    await wait(150);
    return img.toPNG();
}

function downscale(pngLarge, size) {
    return nativeImage
        .createFromBuffer(pngLarge)
        .resize({ width: size, height: size, quality: 'best' })
        .toPNG();
}

function writeIco(entries) {
    const count = entries.length;
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(count, 4);
    const dirs = [];
    const blobs = [];
    let offset = 6 + 16 * count;
    for (const { size, data } of entries) {
        const e = Buffer.alloc(16);
        e.writeUInt8(size >= 256 ? 0 : size, 0);
        e.writeUInt8(size >= 256 ? 0 : size, 1);
        e.writeUInt8(0, 2);
        e.writeUInt8(0, 3);
        e.writeUInt16LE(1, 4);
        e.writeUInt16LE(32, 6);
        e.writeUInt32LE(data.length, 8);
        e.writeUInt32LE(offset, 12);
        dirs.push(e);
        blobs.push(data);
        offset += data.length;
    }
    return Buffer.concat([header, ...dirs, ...blobs]);
}

// PNG-based ICNS for macOS (accepted by Finder/Dock/electron-builder)
function writeIcns(entries) {
    const typeBySize = { 16: 'icp4', 32: 'icp5', 64: 'icp6', 128: 'ic07', 256: 'ic08', 512: 'ic09', 1024: 'ic10' };
    const header = Buffer.alloc(8);
    header.write('icns', 0, 'ascii');
    const parts = [header];
    let total = 8;
    for (const { size, data } of entries) {
        const type = typeBySize[size];
        if (!type) continue;
        const chunk = Buffer.alloc(8 + data.length);
        chunk.write(type, 0, 'ascii');
        chunk.writeUInt32BE(8 + data.length, 4);
        data.copy(chunk, 8);
        parts.push(chunk);
        total += chunk.length;
    }
    const out = Buffer.alloc(total);
    let off = 0;
    for (const p of parts) {
        p.copy(out, off);
        off += p.length;
    }
    out.writeUInt32BE(total, 4);
    return out;
}

app.whenReady().then(async () => {
    try {
        const large = {};
        for (const key of ['master', 's32', 's16']) {
            large[key] = await rasterizeLarge(readSvg(key));
        }
        const sized = (size) => downscale(large[sourceForSize(size)], size);

        // window icon
        fs.writeFileSync(path.join(ROOT, 'assets', 'icon.png'), sized(256));

        // notification area (tray) icon: one file per display scale so the
        // 16px and 24px sizes use the ring-only artwork (Electron picks the
        // @1.5x / @2x files automatically)
        fs.writeFileSync(path.join(ROOT, 'assets', 'tray.png'), sized(16));
        fs.writeFileSync(path.join(ROOT, 'assets', 'tray@1.5x.png'), sized(24));
        fs.writeFileSync(path.join(ROOT, 'assets', 'tray@2x.png'), sized(32));

        // in-app header logo (full colour, same artwork as the window icon)
        fs.writeFileSync(path.join(ROOT, 'public', 'images', 'logo.png'), sized(256));

        // favicons
        fs.writeFileSync(path.join(ROOT, 'public', 'favicon-32.png'), sized(32));
        fs.writeFileSync(path.join(ROOT, 'public', 'favicon-16.png'), sized(16));

        // ico (installer, exe, shortcuts)
        const icoPngs = ICO_SIZES.map((size) => {
            const data = sized(size);
            console.log('ico', size + 'px', sourceForSize(size), data.length, 'bytes');
            return { size, data };
        });
        fs.writeFileSync(path.join(ROOT, 'assets', 'icon.ico'), writeIco(icoPngs));

        // macOS icon (PNG-based icns)
        const icnsPngs = ICNS_SIZES.map((s) => ({
            size: s,
            data: s === SUPERSAMPLE ? large.master : sized(s)
        }));
        fs.writeFileSync(path.join(ROOT, 'assets', 'icon.icns'), writeIcns(icnsPngs));

        console.log('OK: assets/icon.png, assets/tray*.png, assets/icon.ico, assets/icon.icns, public/images/logo.png, public/favicon-16/32.png');
    } catch (e) {
        console.error('make-icon failed:', (e && e.stack) || e);
        process.exitCode = 1;
    }
    app.exit(process.exitCode || 0);
});
