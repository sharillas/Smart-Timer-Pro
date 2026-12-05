// Collects what a GitHub release publishes into release-files/ (run after the installer and the Companion package are built):
//   node scripts/prepare-release.js [vX.Y.Z]
// - the installer, its blockmap and latest.yml, with the dashed names latest.yml points at
// - the Companion package of the same version
// - notes.md, the CHANGELOG entry of the version
// A tag that is not the package version, or a missing file, stops the release.

const fs = require('fs');
const path = require('path');

function changelogSection(text, version) {
    const lines = String(text).replace(/\r\n/g, '\n').split('\n');
    const head = '## [' + version + ']';
    const start = lines.findIndex((l) => l.startsWith(head));
    if (start === -1) throw new Error('docs/CHANGELOG.md has no entry for ' + version);
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
        if (lines[i].startsWith('## [')) { end = i; break; }
    }
    return lines.slice(start + 1, end).join('\n').trim();
}

function releaseAssetName(name) {
    return name.replace(/ /g, '-');
}

function prepareRelease(opts) {
    const root = opts.root;
    const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
    if (opts.tag && opts.tag !== 'v' + version) {
        throw new Error('tag ' + opts.tag + ' is not the package version v' + version);
    }
    const notes = changelogSection(fs.readFileSync(path.join(root, 'docs', 'CHANGELOG.md'), 'utf8'), version);

    const installer = 'Smart Timer Pro Setup ' + version + '.exe';
    const companion = 'companion-module-smart-timer-pro-' + version + '.tgz';
    const sources = [
        path.join(root, 'dist', installer),
        path.join(root, 'dist', installer + '.blockmap'),
        path.join(root, 'dist', 'latest.yml'),
        path.join(root, 'companion', 'smart-timer-pro', companion),
    ];
    for (const src of sources) {
        if (!fs.existsSync(src)) throw new Error('missing ' + path.relative(root, src));
    }

    const out = path.join(root, 'release-files');
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out);
    for (const src of sources) fs.copyFileSync(src, path.join(out, releaseAssetName(path.basename(src))));
    fs.writeFileSync(path.join(out, 'notes.md'), notes + '\n');
    return out;
}

module.exports = { changelogSection, releaseAssetName, prepareRelease };

if (require.main === module) {
    try {
        const out = prepareRelease({ root: path.join(__dirname, '..'), tag: process.argv[2] || '' });
        console.log('release files ready in ' + out + ': ' + fs.readdirSync(out).join(', '));
    } catch (e) {
        console.error('prepare-release: ' + e.message);
        process.exit(1);
    }
}
