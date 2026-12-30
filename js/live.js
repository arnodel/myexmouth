// The information that needs a connection. The last answers are kept, to be shown when offline.
import { HOUR, MINUTE } from './time.js';

const PLACE = 'latitude=50.617&longitude=-3.408';
const OFFSHORE = 'latitude=50.60&longitude=-3.40';
const FLOOD_DIST = 8; // km
const TIMEOUT = 15 * 1000;

export const SOURCES = {
    weather: {
        url: `https://api.open-meteo.com/v1/forecast?${PLACE}&timezone=Europe%2FLondon&timeformat=unixtime&wind_speed_unit=mph&forecast_days=7`
            + '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m,wind_direction_10m'
            + '&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,is_day,wind_speed_10m,wind_gusts_10m,wind_direction_10m'
            + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant',
        refresh: 15 * MINUTE,
        expiry: 6 * HOUR, // too old to be called the current weather
        isValid: data => Array.isArray(data.hourly?.wind_gusts_10m) && Array.isArray(data.hourly.apparent_temperature) && Array.isArray(data.daily?.sunrise) && !!data.current,
    },
    sea: {
        url: `https://marine-api.open-meteo.com/v1/marine?${OFFSHORE}&current=wave_height,sea_surface_temperature`,
        refresh: 30 * MINUTE,
        expiry: 12 * HOUR,
        isValid: data => !!data.current,
    },
    floods: {
        url: `https://environment.data.gov.uk/flood-monitoring/id/floods?lat=50.617&long=-3.408&dist=${FLOOD_DIST}`,
        refresh: 10 * MINUTE,
        expiry: HOUR, // never show an old "no warnings"
        isValid: data => Array.isArray(data.items),
    },
};

const keyOf = name => `exmouth-${name}`; // other apps may share the same storage

// The last answer: { time, data }, or null when there is none, or when it is too old
export function saved(name, now = Date.now(), storage = localStorage) {
    try {
        const answer = JSON.parse(storage.getItem(keyOf(name)));
        return answer && now - answer.time < SOURCES[name].expiry && SOURCES[name].isValid(answer.data) ? answer : null;
    } catch {
        return null;
    }
}

// Asks again if the last answer is no longer fresh. Fails when there is no valid answer.
export async function refresh(name, now = Date.now(), storage = localStorage) {
    const { url, refresh: interval, isValid } = SOURCES[name];
    const last = saved(name, now, storage);
    if (last && now - last.time < interval) return last;
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), cache: 'no-store' });
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    const data = await response.json();
    if (!isValid(data)) throw new Error(`${name}: unexpected answer`);
    const answer = { time: now, data };
    try {
        storage.setItem(keyOf(name), JSON.stringify(answer));
    } catch { /* no space left */ }
    return answer;
}

// The warnings in force, most serious first
export const activeFloods = ({ items }) => items
    .filter(({ severityLevel }) => severityLevel < 4) // 4 is "no longer in force"
    .sort((a, b) => a.severityLevel - b.severityLevel);
