// Writes the version of the app in js/version.js, and the list of its files, with their
// fingerprints, in sw.js. To run before every release: without it, the people who already have the
// app would not get the new version.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = new URL('../', import.meta.url);
const LIST = /^const FILES = \{[^}]*\};/m;
const VERSION = /^export const VERSION = \{ date: '(.*)', code: '(.*)' \};/m;
const VERSION_FILE = 'js/version.js';

const FOLDERS = ['js', 'css', 'icons'];
const OTHERS = ['index.html', 'manifest.webmanifest', 'tides.json'];

const hashOf = (content, encoding) => createHash('sha256').update(content).digest(encoding);

// The fingerprints of the files, by path
export function listFiles() {
    const paths = [...OTHERS, ...FOLDERS.flatMap(folder => readdirSync(new URL(folder, ROOT)).filter(name => !name.startsWith('.')).map(name => `${folder}/${name}`))];
    return Object.fromEntries(paths.sort().map(path => [path, `sha256-${hashOf(readFileSync(new URL(path, ROOT)), 'base64')}`]));
}

// Returns the new content of js/version.js and sw.js. When nothing else has changed, they don't
// either: the date is that of the last change.
export function stamp(versionScript, worker, today) {
    const files = listFiles();
    const others = Object.entries(files).filter(([path]) => path !== VERSION_FILE);
    const code = hashOf(JSON.stringify(others), 'hex').slice(0, 7);
    const newVersion = versionScript.match(VERSION)[2] === code
        ? versionScript
        : versionScript.replace(VERSION, `export const VERSION = { date: '${today}', code: '${code}' };`);

    files[VERSION_FILE] = `sha256-${hashOf(newVersion, 'base64')}`;
    const lines = Object.entries(files).map(([path, hash]) => `    '${path}': '${hash}',\n`);
    return [newVersion, worker.replace(LIST, () => `const FILES = {\n${lines.join('')}};`)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const scripts = [new URL(VERSION_FILE, ROOT), new URL('sw.js', ROOT)];
    const [versionScript, worker] = scripts.map(script => readFileSync(script, 'utf8'));
    const today = new Date().toLocaleDateString('sv'); // like 2026-12-28
    stamp(versionScript, worker, today).forEach((content, i) => writeFileSync(scripts[i], content));
}
