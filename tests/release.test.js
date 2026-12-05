const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { changelogSection, releaseAssetName, prepareRelease } = require('../scripts/prepare-release');

const CHANGELOG = [
    '# Changelog', '',
    '## [4.0.0] - 2026-12-05', '', '### New Features', '- one', '- two', '',
    '## [3.0.1] - 2026-10-03', '', '### Fixes', '- old', '',
].join('\n');

function workflow() {
    return fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8').replace(/\r\n/g, '\n');
}

function fixture(version, over) {
    over = over || {};
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-rel-'));
    fs.mkdirSync(path.join(root, 'dist'));
    fs.mkdirSync(path.join(root, 'docs'));
    fs.mkdirSync(path.join(root, 'companion', 'smart-timer-pro'), { recursive: true });
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version }));
    fs.writeFileSync(path.join(root, 'docs', 'CHANGELOG.md'), CHANGELOG);
    fs.writeFileSync(path.join(root, 'dist', `Smart Timer Pro Setup ${version}.exe`), 'exe');
    fs.writeFileSync(path.join(root, 'dist', `Smart Timer Pro Setup ${version}.exe.blockmap`), 'map');
    fs.writeFileSync(path.join(root, 'dist', 'latest.yml'), `version: ${version}\npath: Smart-Timer-Pro-Setup-${version}.exe\n`);
    if (over.noCompanion !== true) {
        fs.writeFileSync(path.join(root, 'companion', 'smart-timer-pro', `companion-module-smart-timer-pro-${version}.tgz`), 'tgz');
    }
    return root;
}

test('changelogSection returns the body of one version, without its heading or the next version', () => {
    const body = changelogSection(CHANGELOG, '4.0.0');
    assert.ok(body.startsWith('### New Features'));
    assert.ok(body.includes('- two'));
    assert.ok(!body.includes('3.0.1'));
    assert.ok(!body.includes('- old'));
});

test('changelogSection reads the last version in the file', () => {
    assert.strictEqual(changelogSection(CHANGELOG, '3.0.1'), '### Fixes\n- old');
});

test('changelogSection refuses a version that has no entry', () => {
    assert.throws(() => changelogSection(CHANGELOG, '9.9.9'), /9\.9\.9/);
});

test('releaseAssetName turns spaces into dashes, the names latest.yml points at', () => {
    assert.strictEqual(releaseAssetName('Smart Timer Pro Setup 4.0.0.exe'), 'Smart-Timer-Pro-Setup-4.0.0.exe');
    assert.strictEqual(releaseAssetName('latest.yml'), 'latest.yml');
});

test('prepareRelease writes the four assets with dashed names and the notes', () => {
    const root = fixture('4.0.0');
    const out = prepareRelease({ root, tag: 'v4.0.0' });
    assert.deepStrictEqual(fs.readdirSync(out).sort(), [
        'Smart-Timer-Pro-Setup-4.0.0.exe',
        'Smart-Timer-Pro-Setup-4.0.0.exe.blockmap',
        'companion-module-smart-timer-pro-4.0.0.tgz',
        'latest.yml',
        'notes.md',
    ]);
    assert.ok(fs.readFileSync(path.join(out, 'notes.md'), 'utf8').includes('- one'));
});

test('prepareRelease without a tag uses the package version', () => {
    const root = fixture('4.0.0');
    assert.doesNotThrow(() => prepareRelease({ root, tag: '' }));
});

test('prepareRelease refuses a tag that is not the package version', () => {
    const root = fixture('4.0.0');
    assert.throws(() => prepareRelease({ root, tag: 'v4.0.1' }), /4\.0\.1/);
});

test('prepareRelease refuses a missing installer, so a release is never published without it', () => {
    const root = fixture('4.0.0');
    fs.unlinkSync(path.join(root, 'dist', 'Smart Timer Pro Setup 4.0.0.exe'));
    assert.throws(() => prepareRelease({ root, tag: 'v4.0.0' }), /Setup 4\.0\.0\.exe/);
});

test('prepareRelease refuses a missing Companion package', () => {
    const root = fixture('4.0.0', { noCompanion: true });
    assert.throws(() => prepareRelease({ root, tag: 'v4.0.0' }), /companion-module-smart-timer-pro-4\.0\.0\.tgz/);
});

test('the release workflow builds the Companion module with npm install and publishes the prepared files', () => {
    const yml = workflow();
    const release = yml.slice(yml.indexOf('\n  release:'));
    assert.ok(!/npm ci && node scripts\/package\.js/.test(release), 'the Companion folder has no lockfile, npm ci fails there');
    assert.ok(/npm install[^\n]*&& node scripts\/package\.js/.test(release));
    assert.ok(release.includes('node scripts/prepare-release.js'));
    assert.ok(release.includes('body_path: release-files/notes.md'));
    assert.ok(!release.includes('generate_release_notes'));
    assert.ok(!release.includes('dist/Smart Timer Pro Setup'), 'the dotted GitHub names must not be published');
});

test('the release workflow can be run by hand without publishing', () => {
    const yml = workflow();
    assert.ok(/\n {2}workflow_dispatch:/.test(yml));
    const step = yml.slice(yml.indexOf('name: Create Release'));
    assert.ok(step.includes("if: github.ref_type == 'tag'"));
});
