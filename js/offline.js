// Keeps the app on the device, installs it, and tells when there is a new version. See sw.js.

const CHECK_INTERVAL = 60 * 60 * 1000; // milliseconds between two searches for a new version

// Developing would be painful if the browser kept the files: on the developer's own computer, it
// only does so on this port.
const LOCAL_PORT = '8191';

const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export const isAppleMobile = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPads claim to be Macs

export const canInstallByHand = () => !isInstalled() && isAppleMobile();

// Calls onReady when the app works offline, sometimes twice, and onUpdate with a function that starts the new
// version when there is one.
export async function keepOffline({ onReady, onUpdate }) {
    if (!('serviceWorker' in navigator)) return;
    if (['localhost', '127.0.0.1'].includes(location.hostname) && location.port !== LOCAL_PORT) return;
    try {
        const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
        navigator.serviceWorker.ready.then(onReady);
        // On the first visit, the service worker only takes over a little later.
        navigator.serviceWorker.addEventListener('controllerchange', onReady);
        watchForUpdates(registration, onUpdate);
        if (isInstalled() && navigator.storage?.persist) await navigator.storage.persist();
    } catch (err) {
        console.error('The app will not work offline:', err);
    }
}

function watchForUpdates(registration, onUpdate) {
    const offer = worker => onUpdate(() => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        worker.postMessage('update');
    });
    const watch = worker => worker.addEventListener('statechange', () => {
        // Without a controller, this is the first visit and not an update.
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
    });
    if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
    if (registration.installing) watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));

    // An installed app can stay open for days.
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => {
        if (document.hidden || Date.now() - lastCheck < CHECK_INTERVAL) return;
        lastCheck = Date.now();
        registration.update().catch(() => {}); // offline
    });
}

// Calls onChange with a function that opens the browser's own installation dialog, or with null
// when installing is not possible, or no longer.
export function watchInstallation(onChange) {
    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault(); // we have our own button
        onChange(async () => {
            onChange(null); // the event can only be used once
            await event.prompt();
        });
    });
    window.addEventListener('appinstalled', () => onChange(null));
}
