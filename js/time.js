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

export function formatDuration(milliseconds) {
    const minutes = Math.round(milliseconds / MINUTE);
    if (minutes < 60) return `${minutes}\u00a0min`;
    return `${Math.floor(minutes / 60)}\u00a0h\u00a0${String(minutes % 60).padStart(2, '0')}`;
}
