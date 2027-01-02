// Dates and times in Exmouth, wherever the user is. Times are in milliseconds, as in Date.now().

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

const ZONE = 'Europe/London';
const format = options => {
    const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, ...options });
    return time => formatter.format(time);
};

export const formatTime = format({ hour: '2-digit', minute: '2-digit' });
export const formatDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
export const formatShortDay = format({ weekday: 'short', day: 'numeric', month: 'short' });
const clock = format({ hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' });

// The date, like 2026-12-31
export const dateOf = time => new Date(time).toLocaleDateString('sv', { timeZone: ZONE });

export function startOfDay(time) {
    const [hours, minutes, seconds] = clock(time).split(':').map(Number);
    const start = Math.floor(time / 1000) * 1000 - hours * HOUR - minutes * MINUTE - seconds * 1000;
    // An hour off when the clocks changed since midnight
    const hour = Number(clock(start).split(':')[0]);
    return hour === 0 ? start : start + (hour > 12 ? 24 - hour : -hour) * HOUR;
}

// The starts of a number of days, the first being that of the given time
export function days(time, count) {
    const starts = [startOfDay(time)];
    while (starts.length < count) starts.push(startOfDay(starts.at(-1) + 30 * HOUR));
    return starts;
}

// The time at which clocks show the given hour of a day, even when they change that day
export function atHour(day, hour) {
    const time = day + hour * HOUR;
    return time + (hour - Number(clock(time).split(':')[0])) * HOUR;
}

// For what is only known within several minutes
export const formatAbout = time => formatTime(Math.round(time / (5 * MINUTE)) * 5 * MINUTE);

export function formatAboutDuration(milliseconds) {
    const minutes = Math.max(5, Math.round(milliseconds / MINUTE / 5) * 5);
    if (minutes < 60) return `${minutes}\u00a0minutes`;
    const halves = Math.round(minutes / 30);
    return `${halves === 2 ? 'an' : `${Math.floor(halves / 2)}${halves % 2 ? '½' : ''}`}\u00a0hour${halves === 2 ? '' : 's'}`;
}
