// User interface
import { drawTide, formatLevel } from './chart.js';
import { groups } from './links.js';
import { SOURCES, activeFloods, refresh, saved } from './live.js';
import { canInstallByHand, keepOffline, watchInstallation } from './offline.js';
import { Tide } from './tide.js';
import { HOUR, MINUTE, days, formatDay, formatDuration, formatShortDay, formatTime, startOfDay } from './time.js';
import { VERSION } from './version.js';
import { describeWeather, windDirection } from './weather.js';

const HOURS_SHOWN = 24;
const DAYS_SHOWN = 7;
const TURNING = 15 * MINUTE; // around high and low water, the sea hardly moves
const STALE = HOUR; // when to say how old the weather is

const $ = id => document.getElementById(id);

let tide = null;
const live = {}; // by name: { time, data }, or null
const failed = new Set(); // names of the sources that didn't answer the last time

// Builds an element. Texts are never interpreted as HTML, as some come from other sites.
function el(name, attributes = {}, ...children) {
    const element = document.createElement(name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    element.append(...children.filter(child => child !== null));
    return element;
}

function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'use')).setAttribute('href', `#icon-${name}`);
    return svg;
}

const degrees = value => `${Math.round(value) || 0}°`.replace('-', '−');

// The forecast of the day starting at the given time, or null
function forecastOf(day) {
    const daily = live.weather?.data.daily;
    const i = daily ? daily.sunrise.findIndex(sunrise => startOfDay(sunrise * 1000) === day) : -1;
    if (i < 0) return null;
    return {
        sunrise: daily.sunrise[i] * 1000, sunset: daily.sunset[i] * 1000, code: daily.weather_code[i],
        max: daily.temperature_2m_max[i], min: daily.temperature_2m_min[i], rain: daily.precipitation_probability_max[i],
    };
}

function turnItem({ time, level, isHigh }, now = -Infinity) {
    return el('li', time < now ? { class: 'past' } : {}, isHigh ? 'High' : 'Low', el('strong', {}, formatTime(time)), formatLevel(level));
}

function showTide(now) {
    const [from, to] = days(now, 2);
    const near = tide.turns(now - TURNING, now + 15 * HOUR);
    const next = near.find(({ time }) => time > now);
    const turning = near.find(({ time }) => Math.abs(time - now) <= TURNING);
    if (turning) $('tide-now').textContent = turning.isHigh ? 'It’s high tide' : 'It’s low tide';
    else $('tide-now').textContent = next.isHigh ? 'The tide is coming in' : 'The tide is going out';
    $('tide-next').textContent = `${next.isHigh ? 'High' : 'Low'} water around ${formatTime(next.time)}, in ${formatDuration(next.time - now)}`;
    drawTide($('tide-chart'), tide, { from, to, now, daylight: forecastOf(from) });
    $('tide-turns').replaceChildren(...tide.turns(from, to).map(turn => turnItem(turn, now)));
}

function showFloods() {
    const link = text => el('a', { href: 'https://www.gov.uk/check-flooding', target: '_blank', rel: 'noopener' }, text);
    if (!live.floods) {
        const text = failed.has('floods') ? ['Flood warnings can’t be checked at the moment. ', link('See GOV.UK')] : ['Checking flood warnings…'];
        $('floods').replaceChildren(el('p', { class: 'small' }, ...text));
        return;
    }
    const active = activeFloods(live.floods.data);
    $('floods').replaceChildren(...active.map(({ severity, description }) => el('div', { class: 'warning' },
        el('strong', {}, severity || 'Flood warning'), el('p', {}, description || ''), link('What to do'))));
    if (!active.length) $('floods').append(el('p', { class: 'small' }, 'No flood warnings around Exmouth'));
}

function showWeather(now) {
    if (!live.weather) {
        $('weather').replaceChildren(el('p', {}, failed.has('weather') ? 'The weather is not available. It will come back with a connection.' : 'Loading the weather…'));
        return;
    }
    const { time, data: { current, hourly } } = live.weather;
    const { text, icon: name } = describeWeather(current.weather_code, current.is_day === 1);
    const wind = `Wind ${Math.round(current.wind_speed_10m)} mph from the ${windDirection(current.wind_direction_10m)}, gusts ${Math.round(current.wind_gusts_10m)}`;
    const first = hourly.time.findIndex(hour => hour * 1000 > now);
    const hours = first < 0 ? [] : hourly.time.slice(first, first + HOURS_SHOWN).map((hour, i) => el('li', {},
        formatTime(hour * 1000),
        icon(describeWeather(hourly.weather_code[first + i], hourly.is_day[first + i] === 1).icon),
        el('strong', {}, degrees(hourly.temperature_2m[first + i])),
        el('span', { title: 'Chance of rain' }, `${hourly.precipitation_probability[first + i] ?? 0}%`)));
    $('weather').replaceChildren(
        el('div', { class: 'weather-now' }, icon(name), el('div', {},
            el('strong', {}, `${degrees(current.temperature_2m)}, ${text.toLowerCase()}`),
            el('p', {}, `Feels like ${degrees(current.apparent_temperature)}. ${wind}`),
            now - time > STALE ? el('p', { class: 'small' }, `As of ${formatTime(time)}`) : null)),
        el('ol', { class: 'hours', tabindex: '0', 'aria-label': 'Next hours: weather, temperature and chance of rain' }, ...hours),
        el('p', { class: 'small' }, 'Next 24 hours, with the chance of rain'));
}

function showSea(now) {
    const facts = [];
    const current = live.sea?.data.current;
    if (Number.isFinite(current?.sea_surface_temperature)) facts.push(['Sea', degrees(current.sea_surface_temperature)]);
    if (Number.isFinite(current?.wave_height)) facts.push(['Waves', `${current.wave_height.toFixed(1)} m`]);
    const forecast = forecastOf(startOfDay(now));
    if (forecast) facts.push(['Sunrise', formatTime(forecast.sunrise)], ['Sunset', formatTime(forecast.sunset)]);
    $('sea').replaceChildren(facts.length ? el('dl', { class: 'facts' }, ...facts.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value)))) : '');
}

function showWeek(now) {
    const starts = days(now, DAYS_SHOWN + 1);
    $('week-days').replaceChildren(...starts.slice(0, -1).map((from, i) => {
        const forecast = forecastOf(from);
        const weather = forecast && describeWeather(forecast.code);
        return el('section', { class: 'day' },
            el('div', { class: 'day-header' }, el('h2', {}, i === 0 ? 'Today' : formatShortDay(from)),
                ...forecast ? [icon(weather.icon), el('span', {}, `${degrees(forecast.max)} / ${degrees(forecast.min)}`)] : []),
            el('ol', {}, ...tide.turns(from, starts[i + 1]).map(turn => turnItem(turn))),
            forecast && el('p', { class: 'small' }, `${weather.text}, ${forecast.rain ?? 0}% chance of rain. Daylight ${formatTime(forecast.sunrise)} to ${formatTime(forecast.sunset)}`));
    }));
}

function show() {
    const now = Date.now();
    $('date').textContent = formatDay(now);
    if (tide) {
        showTide(now);
        showWeek(now);
    }
    showFloods();
    showWeather(now);
    showSea(now);
}

async function update() {
    await Promise.all(Object.keys(SOURCES).map(async name => {
        try {
            live[name] = await refresh(name);
            failed.delete(name);
        } catch (err) {
            console.error(err);
            live[name] = saved(name);
            failed.add(name);
        }
        show();
    }));
}

function showLinks() {
    $('links').replaceChildren(...groups.map(({ title, links }) => el('section', {}, el('h2', {}, title),
        el('ul', {}, ...links.map(({ name, note, url }) => el('li', {},
            el('a', url.startsWith('tel:') ? { href: url } : { href: url, target: '_blank', rel: 'noopener' },
                el('strong', {}, name), note ? el('span', { class: 'small' }, note) : null)))))));
}

function openTab(name) {
    for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== name;
    for (const button of document.querySelectorAll('nav button')) {
        if (button.dataset.tab === name) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    }
    scrollTo(0, 0);
    show(); // the chart depends on the width of its screen, unknown while it was hidden
}

async function start() {
    for (const name of Object.keys(SOURCES)) live[name] = saved(name);
    showLinks();
    for (const button of document.querySelectorAll('nav button')) button.addEventListener('click', () => openTab(button.dataset.tab));
    openTab('today');

    $('version').textContent = `Version of ${VERSION.date} (${VERSION.code})`;
    $('install-ios').hidden = !canInstallByHand();
    watchInstallation(install => {
        $('install').hidden = !install;
        $('install').onclick = install;
    });
    keepOffline({
        onReady: () => {},
        onUpdate: startNewVersion => {
            $('update').hidden = false;
            $('update-now').onclick = startNewVersion;
        },
    });

    let width = innerWidth;
    addEventListener('resize', () => {
        if (innerWidth === width) return; // only the height changes when a phone hides its address bar
        width = innerWidth;
        show();
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
    setInterval(() => { if (!document.hidden) update(); }, MINUTE);

    const loading = update();
    try {
        const response = await fetch('tides.json');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        tide = new Tide(await response.json());
        show();
    } catch (err) {
        console.error('No tides:', err);
        $('tide-now').textContent = 'The tides could not be loaded';
    }
    await loading;
}

start();
