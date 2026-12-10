/**
 * Baut TimeLord.app nach release/. Mit --install wird die App zusätzlich nach /Applications kopiert.
 * Vorher müssen dist/ und dist-electron/ gebaut sein (das erledigen npm run app:build / app:install).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { packager } from '@electron/packager';

const root = path.resolve(import.meta.dirname, '..');
const release = path.join(root, 'release');
/** Zwischenstände (Symbol, App-Inhalt), die am Ende wieder verschwinden. */
const tmp = path.join(release, 'tmp');
const readJson = (file: string) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const pkg = readJson('package.json');

// App-Symbol: electron/icon.svg in allen Größen, die macOS erwartet.
const iconset = path.join(tmp, 'icon.iconset');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(iconset, { recursive: true });
const master = path.join(tmp, 'icon.png');
execFileSync('sips', ['-s', 'format', 'png', path.join(root, 'electron/icon.svg'), '--out', master], { stdio: 'ignore' });
for (const size of [16, 32, 128, 256, 512]) {
  for (const scale of [1, 2]) {
    const px = String(size * scale);
    const name = `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`;
    execFileSync('sips', ['-z', px, px, master, '--out', path.join(iconset, name)], { stdio: 'ignore' });
  }
}
const icon = path.join(tmp, 'icon.icns');
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', icon]);

// In die App kommt nur das Gebaute – weder Quelltext noch node_modules noch der Datenordner.
const stage = path.join(tmp, 'stage');
for (const dir of ['dist', 'dist-electron']) {
  fs.cpSync(path.join(root, dir), path.join(stage, dir), { recursive: true });
}
const dataDir = path.join(root, 'data');
fs.writeFileSync(
  path.join(stage, 'package.json'),
  JSON.stringify(
    {
      name: pkg.name,
      productName: 'TimeLord',
      version: pkg.version,
      type: 'module',
      main: pkg.main,
      // Die App benutzt den Datenordner dieses Projekts weiter (resolveDataDir in electron/main.ts).
      ...(fs.existsSync(dataDir) ? { timelordDataDir: dataDir } : {}),
    },
    null,
    2,
  ),
);

const [outDir] = await packager({
  dir: stage,
  out: release,
  name: 'TimeLord',
  platform: 'darwin',
  arch: process.arch === 'x64' ? 'x64' : 'arm64',
  electronVersion: readJson('node_modules/electron/package.json').version,
  icon,
  appBundleId: 'local.timelord',
  appCategoryType: 'public.app-category.productivity',
  overwrite: true,
  prune: false,
  quiet: true,
});
const appPath = path.join(outDir, 'TimeLord.app');
fs.rmSync(tmp, { recursive: true, force: true });
// Lokale (Ad-hoc-)Signatur über das ganze Bündel; nach dem Umbenennen stimmt die mitgelieferte nicht mehr.
execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'ignore' });

if (process.argv.includes('--install')) {
  const target = '/Applications/TimeLord.app';
  fs.rmSync(target, { recursive: true, force: true });
  execFileSync('ditto', [appPath, target]);
  console.log(`Installiert: ${target}`);
} else {
  console.log(`Fertig: ${appPath}`);
}
