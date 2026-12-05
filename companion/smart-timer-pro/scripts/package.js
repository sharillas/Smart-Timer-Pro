// Builds the module package with the official Companion packager and names it the way the
// release workflow expects: companion-module-smart-timer-pro-<version>.tgz
// (the licence rules are ignored on purpose: the module's licence is not ours to change here)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'companion', 'manifest.json'), 'utf8'));

if (manifest.version !== pkg.version) {
    console.error(`manifest.json says ${manifest.version} but package.json says ${pkg.version}: keep them equal.`);
    process.exit(1);
}

const bin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'companion-module-build.cmd' : 'companion-module-build');
const result = spawnSync(bin, ['--ignore-license-rules'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
if (result.status !== 0) {
    console.error('companion-module-build failed');
    process.exit(result.status || 1);
}

const built = path.join(root, `${pkg.shortname}-${pkg.version}.tgz`);
const wanted = path.join(root, `${pkg.name}-${pkg.version}.tgz`);
if (!fs.existsSync(built)) {
    console.error('Expected the packager to write ' + path.basename(built));
    process.exit(1);
}
fs.renameSync(built, wanted);
fs.rmSync(path.join(root, 'pkg'), { recursive: true, force: true });
console.log('Wrote ' + path.basename(wanted));
