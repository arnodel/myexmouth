// User interface
import { drawTide, drawWind, formatLevel } from './chart.js';
import { groups } from './links.js';
import { SOURCES, activeFloods, refresh, saved } from './live.js';
import { canInstallByHand, keepOffline, watchInstallation } from './offline.js';
import { daylight } from './sun.js';
import { Tide } from './tide.js';
import { HOUR, MINUTE, days, formatDay, formatDuration, formatShortDay, formatTime, startOfDay } from './time.js';
import { VERSION } from './version.js';
import { arrowAngle, describeWeather, describeWind, windDirection } from './weather.js';

const HOURS_SHOWN = 24;
const DAYS_SHOWN = 7;
const TURNING = 15 * MINUTE; // around high and low water, the sea hardly moves
const INVITE_CLOSED = 'exmouth-invite-closed'; // localStorage key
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

function icon(name, angle = 0) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'use')).setAttribute('href', `#icon-${name}`);
    if (angle) svg.style.transform = `rotate(${angle}deg)`;
    return svg;
}

const degrees = value => `${Math.round(value) || 0}°`.replace('-', '−');

// The forecast of the day starting at the given time, or null
function forecastOf(day) {
    const daily = live.weather?.data.daily;
    const i = daily ? daily.sunrise.findIndex(sunrise => startOfDay(sunrise * 1000) === day) : -1;
    if (i < 0) return null;
    return {
        code: daily.weather_code[i],
        max: daily.temperature_2m_max[i], min: daily.temperature_2m_min[i], rain: daily.precipitation_probability_max[i],
        wind: daily.wind_speed_10m_max[i], gust: daily.wind_gusts_10m_max[i], direction: daily.wind_direction_10m_dominant[i],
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
    drawTide($('tide-chart'), tide, { from, to, now, daylight: daylight(from) });
    $('tide-turns').replaceChildren(...tide.turns(from, to).map(turn => turnItem(turn, now)));
}

function showSun(now) {
    const [today, tomorrow] = days(now, 2).map(daylight);
    const [name, next] = [['Sunrise', today.sunrise], ['Sunset', today.sunset], ['Sunrise', tomorrow.sunrise]].find(([, time]) => time > now);
    const event = (label, picture, time) => el('span', { class: 'sun-time' }, icon(picture), el('span', { class: 'hidden-text' }, `${label} `), el('strong', {}, formatTime(time)));
    $('sun').replaceChildren(event('Sunrise', 'sunrise', today.sunrise), event('Sunset', 'sunset', today.sunset),
        el('span', {}, `${name} in ${formatDuration(next - now)}`),
        el('p', { class: 'small' }, `Light enough for a walk from about ${formatTime(today.dawn)} to ${formatTime(today.dusk)}`));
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

// Temperature and wind, side by side
function showCurrent(now) {
    if (!live.weather) {
        $('current').replaceChildren(el('p', {}, failed.has('weather') ? 'The weather and the wind are not available. They will come back with a connection.' : 'Loading the weather…'));
        return;
    }
    const { time, data: { current } } = live.weather;
    const { text, icon: name } = describeWeather(current.weather_code, current.is_day === 1);
    const direction = windDirection(current.wind_direction_10m);
    const reading = (picture, value, unit, ...lines) => el('div', { class: 'reading' }, picture,
        el('div', {}, el('strong', {}, value, el('small', {}, unit)), ...lines.map(line => el('p', {}, line))));
    $('current').replaceChildren(
        el('div', { class: 'readings' },
            reading(icon(name), degrees(current.temperature_2m), '', text, `Feels like ${degrees(current.apparent_temperature)}`),
            reading(icon('arrow', arrowAngle(current.wind_direction_10m)), `${Math.round(current.wind_speed_10m)}`, ' mph', `From the ${direction}`, `Gusts ${Math.round(current.wind_gusts_10m)} mph`)),
        now - time > STALE ? el('p', { class: 'small' }, `As of ${formatTime(time)}`) : '');
}

function showWind(now) {
    const [from, to] = days(now, 2);
    const hourly = live.weather?.data.hourly;
    const hours = (hourly?.time ?? []).map((time, i) => ({
        time: time * 1000, speed: hourly.wind_speed_10m[i], gust: hourly.wind_gusts_10m[i], direction: hourly.wind_direction_10m[i],
    })).filter(({ time, speed, gust }) => time >= from && time <= to && speed !== null && gust !== null);
    const isComplete = hours[0]?.time === from && hours.at(-1).time > now;
    $('wind').hidden = !isComplete;
    if (!isComplete) return;
    const strongest = hours.filter(({ time }) => time > now).reduce((best, hour) => (hour.gust > best.gust ? hour : best));
    const force = describeWind(live.weather.data.current.wind_speed_10m);
    $('wind-next').textContent = `${force} now. Gusts up to ${Math.round(strongest.gust)} mph later, around ${formatTime(strongest.time)}`;
    drawWind($('wind-chart'), hours, { from, to, now, daylight: daylight(from) });
}

function showWeather(now) {
    if (!live.weather) {
        $('weather').replaceChildren();
        return;
    }
    const { hourly } = live.weather.data;
    const first = hourly.time.findIndex(hour => hour * 1000 > now);
    const hours = first < 0 ? [] : hourly.time.slice(first, first + HOURS_SHOWN).map((hour, i) => el('li', {},
        formatTime(hour * 1000),
        icon(describeWeather(hourly.weather_code[first + i], hourly.is_day[first + i] === 1).icon),
        el('strong', {}, degrees(hourly.temperature_2m[first + i])),
        el('span', { title: 'Chance of rain' }, `${hourly.precipitation_probability[first + i] ?? 0}%`)));
    $('weather').replaceChildren(
        el('ol', { class: 'hours', tabindex: '0', 'aria-label': 'Next hours: weather, temperature and chance of rain' }, ...hours),
        el('p', { class: 'small' }, 'Next 24 hours, with the chance of rain'));
}

function showSea() {
    const facts = [];
    const current = live.sea?.data.current;
    if (Number.isFinite(current?.sea_surface_temperature)) facts.push(['Sea', degrees(current.sea_surface_temperature)]);
    if (Number.isFinite(current?.wave_height)) facts.push(['Waves', `${current.wave_height.toFixed(1)} m`]);
    $('sea').replaceChildren(facts.length ? el('dl', { class: 'facts' }, ...facts.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value)))) : '');
}

function showWeek(now) {
    const starts = days(now, DAYS_SHOWN + 1);
    $('week-days').replaceChildren(...starts.slice(0, -1).map((from, i) => {
        const forecast = forecastOf(from);
        const weather = forecast && describeWeather(forecast.code);
        const { sunrise, sunset } = daylight(from);
        return el('section', { class: 'day' },
            el('div', { class: 'day-header' }, el('h2', {}, i === 0 ? 'Today' : formatShortDay(from)),
                ...forecast ? [icon(weather.icon), el('span', {}, `${degrees(forecast.max)} / ${degrees(forecast.min)}`)] : []),
            el('ol', {}, ...tide.turns(from, starts[i + 1]).map(turn => turnItem(turn))),
            forecast && el('p', { class: 'day-wind' }, icon('arrow', arrowAngle(forecast.direction)),
                `${Math.round(forecast.wind)} mph from the ${windDirection(forecast.direction)}, gusts ${Math.round(forecast.gust)}`),
            forecast && el('p', { class: 'small' }, `${weather.text}, ${forecast.rain ?? 0}% chance of rain`),
            el('p', { class: 'small' }, `Sunrise ${formatTime(sunrise)}, sunset ${formatTime(sunset)}`));
    }));
}

function show() {
    const now = Date.now();
    $('date').textContent = formatDay(now);
    if (tide) {
        showTide(now);
        showWeek(now);
    }
    showSun(now);
    showFloods();
    showCurrent(now);
    showWind(now);
    showWeather(now);
    showSea();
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

// Invites to install the app, where it is possible. openPrompt opens the browser's own installation
// dialog, or is null when there is none: on iPhones and iPads, all we can do is explain.
function showInstall(openPrompt) {
    const isPossible = !!openPrompt || canInstallByHand();
    $('invite').hidden = !isPossible || !!localStorage.getItem(INVITE_CLOSED);
    $('install').hidden = !isPossible;
    for (const button of document.querySelectorAll('[data-install]')) {
        button.textContent = openPrompt ? 'Install' : 'Show me how';
        button.onclick = openPrompt || (() => $('install-steps').showModal());
    }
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
    showInstall(null);
    watchInstallation(showInstall);
    $('invite-no').addEventListener('click', () => {
        localStorage.setItem(INVITE_CLOSED, 'yes');
        $('invite').hidden = true;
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
