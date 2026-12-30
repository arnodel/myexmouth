// Keeps the app on the device, so that it works offline.
//
// Every file is listed with its fingerprint. When one changes, so does this script: the browser
// notices, and only downloads the files that changed. The new version waits until the user accepts
// it, or closes the app. A file that does not match its fingerprint is refused, so that old and new
// files are never mixed.
//
// The live information does not go through here: js/live.js keeps the last answers itself.

const FILES = {
    'css/style.css': 'sha256-W4xK6waYDFrynunoKt8M0ZBoDm8ow34XkQULEiWED4M=',
    'icons/icon-180.png': 'sha256-Ng5lNt42WX9KkU/l+QMbw0EM4dvfg1UjtE0l2vhTnlM=',
    'icons/icon-192.png': 'sha256-+Kvqc7cq3PXyVaqPYWrOV7DINNO+WNNvTvq8Vt3c/Tk=',
    'icons/icon-512.png': 'sha256-+mFpE8VIG1uVauICCoF0E73FUoiXujCWaifNLWTuQxQ=',
    'icons/icon.svg': 'sha256-0rxIbEYqlo/kEmDhjZyyqfJdgq3UbUe5RUlxzvDy9yg=',
    'index.html': 'sha256-BEwpkXlz4MHDDPHpI92ZLucVfA1jXSV9GzhpjHPG4rg=',
    'js/app.js': 'sha256-UWayFVcAoTsFJJ4HNMRCBIcC30NMk91IZGDA5wb/h60=',
    'js/chart.js': 'sha256-vOtcLAScK1mAtp+HAUCv7de4P38p3WH8jiLDQQ0XmeE=',
    'js/links.js': 'sha256-r0sgCz/bjVr6C7nYVdId3xwBfDYGqUrIbV0X5GnWaPM=',
    'js/live.js': 'sha256-ZEzXCfXaLgVPCuhHA1D1KV6nvtn2tL8PSAVFBRg2uoU=',
    'js/offline.js': 'sha256-QVMN6jfyDN6itvcUDYCrcJO0AM19M3VEOtklC7d6uWw=',
    'js/sun.js': 'sha256-SwY4sXt5GGl6lXbyMi62beuS9f20VHKU6WmnV12eG7c=',
    'js/tide.js': 'sha256-+exSSSGTPVgvxgZ0qDtx4PzImQsgRx6wVYOem1RmMPY=',
    'js/time.js': 'sha256-k+drPMQwkAgoUh6SP9rOuN7ucoAT0ViZi7M8YHxTFTs=',
    'js/version.js': 'sha256-0QwzE5xg0lqYSrOJxiPJk9PDYeWmHVjLx1p/Qj5P9Gc=',
    'js/weather.js': 'sha256-pTQDQ/md0UHX8eeq5KI5T9NS4bb4uEahM5DGUyjLRtY=',
    'manifest.webmanifest': 'sha256-V4X2jolyKiwXKPICCLLK4RQXGJgWv56xoNoi8hZITYE=',
    'tides.json': 'sha256-fYVgb4/lGnwgpvA4AQYq+FoCfztetGBr/HRxgV7iNOo=',
}; // written by `npm run stamp`

const APP = 'exmouth-files';

// The fingerprint is part of the address, so that two versions can be kept side by side.
const keyOf = path => new URL(`${path}?${encodeURIComponent(FILES[path])}`, self.registration.scope).href;

self.addEventListener('install', event => event.waitUntil(saveFiles()));

self.addEventListener('activate', event => event.waitUntil(removeOldFiles().then(() => self.clients.claim())));

self.addEventListener('message', event => {
    if (event.data === 'update') self.skipWaiting();
});

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (!url.href.startsWith(self.registration.scope)) return;
    const path = decodeURI(url.href.slice(self.registration.scope.length).split(/[?#]/)[0]) || 'index.html';
    if (path in FILES) event.respondWith(file(path, request));
});

async function saveFiles() {
    const cache = await caches.open(APP);
    await Promise.all(Object.entries(FILES).map(async ([path, integrity]) => {
        if (await cache.match(keyOf(path))) return;
        // "no-cache" asks the server whether the browser's own copy is still good.
        const response = await fetch(new URL(path, self.registration.scope), { integrity, cache: 'no-cache' });
        if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
        await cache.put(keyOf(path), response);
    }));
}

async function removeOldFiles() {
    const cache = await caches.open(APP);
    const current = new Set(Object.keys(FILES).map(keyOf));
    for (const { url } of await cache.keys()) {
        if (!current.has(url)) await cache.delete(url);
    }
}

async function file(path, request) {
    const cache = await caches.open(APP);
    return await cache.match(keyOf(path)) || fetch(request);
}
