// Sums up a part of the day in a few words, for those who don't want to read the numbers
import { HOUR, atHour } from './time.js';
import { describeWeather } from './weather.js';

const PARTS = [['morning', 6, 12], ['afternoon', 12, 18], ['evening', 18, 23]]; // hours of the clock
const MIN_LEFT = 2 * HOUR; // with less left of a part, "now" says it all
const RAIN_LIKELY = 60; // percent
const RAIN_POSSIBLE = 30;
const WET = ['rain', 'snow', 'storm']; // icons

// By gusts, in mph, as they are what one feels: each is the lowest of its words
const WINDS = [[60, 'Stormy'], [45, 'Very windy'], [35, 'Windy'], [25, 'Breezy'], [15, 'Light wind'], [0, 'Hardly any wind']];

// By the temperature it feels like
const FEELS = [[25, 'hot'], [19, 'warm'], [13, 'mild'], [8, 'cool'], [2, 'cold'], [-Infinity, 'very cold']];

const find = (scale, value) => scale.find(([from]) => Math.round(value) >= from)[1];
export const windWords = gust => find(WINDS, gust);
export const feelWords = feels => find(FEELS, feels);

// The parts of the day starting at the given time: { name, from, to }
export const partsOf = day => PARTS.map(([name, from, to]) => ({ name, from: atHour(day, from), to: atHour(day, to) }));

// What is left of the day: { name, from, to, isStarted }
export const partsLeft = (day, now) => partsOf(day)
    .map(part => (part.from <= now ? { ...part, from: now, isStarted: true } : { ...part, isStarted: false }))
    .filter(({ from, to, isStarted }) => !isStarted || to - from >= MIN_LEFT);

function mostCommon(values) {
    const count = value => values.filter(other => other === value).length;
    return values.reduce((best, value) => (count(value) > count(best) ? value : best));
}

// hours is a list of { code, isDay, temperature, feels, rain, gust }. Gives { icon, sky, temperature, wind, feel }.
export function sumUp(hours) {
    const isDay = hours.filter(hour => hour.isDay).length * 2 >= hours.length;
    const isWet = code => WET.includes(describeWeather(code).icon);
    const codes = hours.map(({ code }) => code);
    const [wet, dry] = [codes.filter(isWet), codes.filter(code => !isWet(code))];
    const rain = Math.max(...hours.map(hour => hour.rain));
    const sky = describeWeather(dry.length ? mostCommon(dry) : 3, isDay);
    const temperatures = hours.map(({ temperature }) => temperature);
    const summary = {
        icon: sky.icon, sky: sky.text,
        // The warmest of the day, but the coldest of the evening
        temperature: isDay ? Math.max(...temperatures) : Math.min(...temperatures),
        wind: windWords(Math.max(...hours.map(({ gust }) => gust))),
        feel: feelWords(hours.reduce((sum, { feels }) => sum + feels, 0) / hours.length),
    };
    if (rain >= RAIN_LIKELY) {
        const { icon, text } = wet.length ? describeWeather(Math.max(...wet), isDay) : { icon: 'rain', text: 'Rain' };
        return { ...summary, icon, sky: `${text} likely` };
    }
    if (rain >= RAIN_POSSIBLE || wet.length) return { ...summary, sky: `${sky.text}, might rain` };
    return summary;
}
