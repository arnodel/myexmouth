import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { listFiles, stamp } from '../scripts/stamp.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the version and the list of files are up to date (if not, run "npm run stamp")', () => {
    const current = [read('js/version.js'), read('sw.js')];
    const stamped = stamp(...current, '2000-01-01');
    assert.ok(stamped[0] === current[0] && stamped[1] === current[1]);
});

test('a change gives a new version, with a new date', () => {
    const old = "export const VERSION = { date: '1999-12-31', code: 'abcdef0' };\n";
    const [version, worker] = stamp(old, read('sw.js'), '2000-01-01');
    assert.match(version, /date: '2000-01-01', code: '[0-9a-f]{7}'/);
    assert.notEqual(worker, read('sw.js'));
});

test('everything the page and the scripts load is available offline', () => {
    const files = listFiles();
    const page = read('index.html');
    const loaded = [...page.matchAll(/<(?:script|link)[^>]* (?:src|href)="([^":]+)"/g)].map(match => match[1]);
    const manifest = JSON.parse(read('manifest.webmanifest'));
    loaded.push(...manifest.icons.map(({ src }) => src));
    for (const path of Object.keys(files).filter(name => name.startsWith('js/'))) {
        loaded.push(...[...read(path).matchAll(/from '\.\/([\w-]+\.js)'/g)].map(match => `js/${match[1]}`));
        loaded.push(...[...read(path).matchAll(/'([\w-]+\.json)'/g)].map(match => match[1]));
    }
    assert.ok(loaded.length > 10);
    for (const path of loaded) assert.ok(files[path], path);
});
