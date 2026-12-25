// Składa stronę projektu w folderze `pages`: opis w katalogu głównym, a aplikacja w `graj/`.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

rmSync('pages', { recursive: true, force: true });
cpSync('site', 'pages', { recursive: true });
cpSync('dist', 'pages/graj', { recursive: true });
for (const file of ['mascot.svg', 'icon-192.png']) cpSync(`public/${file}`, `pages/${file}`);
for (const subset of ['latin', 'latin-ext']) {
  const font = `baloo-2-${subset}-700-normal.woff2`;
  cpSync(`node_modules/@fontsource/baloo-2/files/${font}`, `pages/fonts/${font}`);
}

const html = readFileSync('site/index.html', 'utf8');
writeFileSync('pages/index.html', html.replaceAll('{{version}}', version));
