// User interface
import { COUNCIL_PAGE, WEEKDAYS, addDays, collections, contents, isValid, notice } from './bins.js';
import { drawTide, drawWind, formatLevel } from './chart.js';
import { feelWords, partsLeft, partsOf, sumUp, windWords } from './glance.js';
import { groups } from './links.js';
import { SOURCES, activeFloods, refresh, saved } from './live.js';
import { canInstallByHand, keepOffline, watchInstallation } from './offline.js';
import { daylight } from './sun.js';
import { Tide } from './tide.js';
import { HOUR, MINUTE, atHour, dateOf, days, formatAbout, formatAboutDuration, formatDay, formatShortDay, formatTime, startOfDay } from './time.js';
import { VERSION } from './version.js';
import { arrowAngle, describeWeather, describeWind, windDirection } from './weather.js';

const HOURS_SHOWN = 24;
const EVENING = 17; // the hour from which today's screen shows tomorrow morning too
const WAKING = [5, 23]; // hours: tides of the night are only on the chart
const DAYS_SHOWN = 7;
const TURNING = 15 * MINUTE; // around high and low water, the sea hardly moves
const INVITE_CLOSED = 'exmouth-invite-closed'; // localStorage key
const BINS = 'exmouth-bins'; // localStorage key: the bin day, or 'no' for people who don't want it
const BINS_LISTED = 6; // collections on the Useful tab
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
    return el('li', time < now ? { class: 'past' } : {}, isHigh ? 'High' : 'Low', el('strong', {}, formatAbout(time)), formatLevel(level));
}

function showTide(now) {
    const [from, to] = days(now, 2);
    const near = tide.turns(now - TURNING, now + 15 * HOUR);
    const next = near.find(({ time }) => time > now);
    const turning = near.find(({ time }) => Math.abs(time - now) <= TURNING);
    if (turning) $('tide-now').textContent = turning.isHigh ? 'It’s high tide' : 'It’s low tide';
    else $('tide-now').textContent = next.isHigh ? 'The tide is coming in' : 'The tide is going out';
    const following = turning === next ? near[near.indexOf(next) + 1] : next;
    $('tide-next').textContent = `${following.isHigh ? 'High' : 'Low'} tide around ${formatAbout(following.time)}, in ${formatAboutDuration(following.time - now)}`;
    drawTide($('tide-chart'), tide, { from, to, now, daylight: daylight(from) });
    $('tide-turns').replaceChildren(...tide.turns(from, to).map(turn => turnItem(turn, now)));
}

function showTomorrowTide(from, to) {
    const turns = tide.turns(from, to);
    const waking = turns.filter(({ time }) => time >= atHour(from, WAKING[0]) && time < atHour(from, WAKING[1]));
    const list = isHigh => waking.filter(turn => turn.isHigh === isHigh).map(({ time }) => formatAbout(time)).join(' and ');
    $('tomorrow-high').textContent = `High tide around ${list(true)}`;
    $('tomorrow-low').textContent = `Low tide around ${list(false)}`;
    drawTide($('tomorrow-tide-chart'), tide, { from, to, now: null, daylight: daylight(from) });
    $('tomorrow-turns').replaceChildren(...turns.map(turn => turnItem(turn)));
}

const sunriseLine = ({ sunrise, dawn }, when = '') => el('p', {}, icon('sunrise'), el('span', {}, el('strong', {}, `Sunrise ${formatTime(sunrise)}`), `${when}, light from ${formatAbout(dawn)}`));
const sunsetLine = ({ sunset, dusk }) => el('p', {}, icon('sunset'), el('span', {}, el('strong', {}, `Sunset ${formatTime(sunset)}`), `, light until ${formatAbout(dusk)}`));

function showSun(now) {
    const [today, tomorrow] = days(now, 2).map(daylight);
    $('sun').replaceChildren(...now < today.sunrise ? [sunriseLine(today), sunsetLine(today)]
        : now < today.dusk ? [sunsetLine(today)] : [sunriseLine(tomorrow, ' tomorrow')]);
    $('tomorrow-sun').replaceChildren(sunriseLine(tomorrow), sunsetLine(tomorrow));
}

function showFloods() {
    const link = text => el('a', { href: 'https://www.gov.uk/check-flooding', target: '_blank', rel: 'noopener' }, text);
    if (!live.floods) {
        const hasFailed = failed.has('floods');
        $('floods').replaceChildren(hasFailed ? el('p', { class: 'small' }, 'Flood warnings can’t be checked at the moment. ', link('See GOV.UK')) : '');
        $('floods').hidden = !hasFailed;
        $('no-floods').textContent = hasFailed ? '' : 'Checking flood warnings…';
        return;
    }
    const active = activeFloods(live.floods.data);
    $('floods').replaceChildren(...active.map(({ severity, description }) => el('div', { class: 'warning' },
        el('strong', {}, severity || 'Flood warning'), el('p', {}, description || ''), link('What to do'))));
    $('floods').hidden = !active.length;
    $('no-floods').textContent = active.length ? '' : 'No flood warnings around Exmouth';
}

const hoursBetween = (from, to) => {
    const hourly = live.weather?.data.hourly;
    return (hourly?.time ?? []).map((time, i) => ({
        time: time * 1000, code: hourly.weather_code[i], isDay: hourly.is_day[i] === 1,
        temperature: hourly.temperature_2m[i], feels: hourly.apparent_temperature[i], rain: hourly.precipitation_probability[i] ?? 0,
        speed: hourly.wind_speed_10m[i], gust: hourly.wind_gusts_10m[i], direction: hourly.wind_direction_10m[i],
    })).filter(({ time, temperature, gust }) => time >= from && time <= to && temperature !== null && gust !== null);
};

const capitalize = text => text[0].toUpperCase() + text.slice(1);

// What the tide does during a part of the day: its turns, or else where it is going
function tideLines(from, to) {
    const turns = tide.turns(from, to);
    if (turns.length) return turns.map(({ time, isHigh }) => `${isHigh ? 'High' : 'Low'} tide around ${formatAbout(time)}`);
    const [next] = tide.turns(to, to + 15 * HOUR);
    return [`Tide ${next.isHigh ? 'coming in' : 'going out'} until ${formatAbout(next.time)}`];
}

// A moment of the day in a few words. summary comes from sumUp, or is null without a forecast.
function glanceRow(title, summary, tides, open = null) {
    const line = (picture, text) => el('span', { class: `glance-line ${picture}` }, icon(picture), text);
    const row = el(open ? 'button' : 'div', { class: 'glance' },
        summary && icon(summary.icon),
        el('span', { class: 'glance-text' },
            el('span', { class: 'glance-title' }, title),
            summary && el('strong', {}, summary.sky),
            summary && line('wind', `${summary.wind}, feels ${summary.feel}`),
            ...tides.map(text => line('tide', text))),
        summary && el('span', { class: 'glance-temperature' }, degrees(summary.temperature)));
    if (open) row.addEventListener('click', open);
    return el('li', {}, row);
}

function partRow(title, { from, to }, open) {
    const hours = hoursBetween(from, to);
    const tides = tide ? tideLines(from, to) : [];
    return hours.length || tides.length ? glanceRow(title, hours.length ? sumUp(hours) : null, tides, open) : null;
}

function showGlance(now) {
    const [today, tomorrow] = days(now, 2);
    const rows = partsLeft(today, now).map(part => partRow(`${part.isStarted ? 'Later this' : 'This'} ${part.name}`, part));
    if (now >= atHour(today, EVENING)) rows.push(partRow('Tomorrow morning', partsOf(tomorrow)[0], () => openTab('tomorrow')));
    if (live.weather) {
        const { time, data: { current } } = live.weather;
        const { text, icon: picture } = describeWeather(current.weather_code, current.is_day === 1);
        rows.unshift(glanceRow(now - time > STALE ? `At ${formatTime(time)}` : 'Now', {
            icon: picture, sky: text, temperature: current.temperature_2m,
            wind: windWords(current.wind_gusts_10m), feel: feelWords(current.apparent_temperature),
        }, []));
    }
    const problem = live.weather ? '' : el('p', { class: 'small' }, failed.has('weather') ? 'The weather and the wind are not available. They will come back with a connection.' : 'Loading the weather…');
    const list = items => el('ol', { class: 'glances' }, ...items.filter(Boolean));
    $('glance').replaceChildren(list(rows), problem);
    $('tomorrow-glance').replaceChildren(list(partsOf(tomorrow).map(part => partRow(capitalize(part.name), part))), problem && problem.cloneNode(true));
}

// Temperature and wind, side by side
function showCurrent() {
    if (!live.weather) {
        $('current').replaceChildren();
        return;
    }
    const { current } = live.weather.data;
    const { text, icon: name } = describeWeather(current.weather_code, current.is_day === 1);
    const reading = (picture, value, unit, ...lines) => el('div', { class: 'reading' }, picture,
        el('div', {}, el('strong', {}, value, el('small', {}, unit)), ...lines.map(line => el('p', {}, line))));
    $('current').replaceChildren(el('div', { class: 'readings' },
        reading(icon(name), degrees(current.temperature_2m), '', text, `Feels like ${degrees(current.apparent_temperature)}`),
        reading(icon('arrow', arrowAngle(current.wind_direction_10m)), `${Math.round(current.wind_speed_10m)}`, ' mph',
            `From the ${windDirection(current.wind_direction_10m)}`, `Gusts ${Math.round(current.wind_gusts_10m)} mph`)));
}

// The wind from midnight to midnight. now is null when it is another day.
function showWind(id, from, to, now) {
    const hours = hoursBetween(from, to);
    const isComplete = hours[0]?.time === from && hours.at(-1).time > (now ?? to - 1);
    $(id).hidden = !isComplete;
    if (!isComplete) return;
    const strongest = hours.filter(({ time }) => time > (now ?? from)).reduce((best, hour) => (hour.gust > best.gust ? hour : best));
    const gusts = `up to ${Math.round(strongest.gust)} mph`;
    $(`${id}-next`).textContent = now === null ? `Gusts ${gusts}, around ${formatTime(strongest.time)}`
        : `${describeWind(live.weather.data.current.wind_speed_10m)} now. Gusts ${gusts} later, around ${formatTime(strongest.time)}`;
    drawWind($(`${id}-chart`), hours, { from, to, now, daylight: daylight(from) });
}

function showWeather(id, from, to, title) {
    const hours = hoursBetween(from, to).map(({ time, code, isDay, temperature, rain }) => el('li', {},
        formatTime(time), icon(describeWeather(code, isDay).icon), el('strong', {}, degrees(temperature)),
        el('span', { title: 'Chance of rain' }, `${rain}%`)));
    $(id).replaceChildren(...hours.length ? [
        el('ol', { class: 'hours', tabindex: '0', 'aria-label': `${title}: weather, temperature and chance of rain` }, ...hours),
        el('p', { class: 'small' }, `${title}, with the chance of rain`)] : []);
}

function showSea() {
    const facts = [];
    const current = live.sea?.data.current;
    if (Number.isFinite(current?.sea_surface_temperature)) facts.push(['Sea', degrees(current.sea_surface_temperature)]);
    if (Number.isFinite(current?.wave_height)) facts.push(['Waves', `${current.wave_height.toFixed(1)} m`]);
    $('sea').replaceChildren(facts.length ? el('dl', { class: 'facts' }, ...facts.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value)))) : '');
}

const savedBins = () => {
    try {
        const bins = JSON.parse(localStorage.getItem(BINS));
        return isValid(bins) ? bins : null;
    } catch {
        return null;
    }
};
const noon = day => Date.parse(`${day}T12:00:00Z`);
const weekdayOf = day => formatDay(noon(day)).split(' ')[0];

// When a holiday might move a collection
const unsureNote = ({ isUnsure }) => (isUnsure ? el('span', { class: 'small' }, ' The bank holiday may change this day: ',
    el('a', { href: COUNCIL_PAGE, target: '_blank', rel: 'noopener' }, 'check with the council'), '.') : null);

function showBins(now) {
    const bins = savedBins();
    const today = dateOf(now);
    $('bins-soon').replaceChildren();
    $('bins').replaceChildren();
    $('tomorrow-bins').replaceChildren();
    $('bins-usual').textContent = bins ? `Your usual day is ${WEEKDAYS[bins.weekday]}.` : 'Choose your usual day once, and the app tells you when to put them out, and which ones.';
    $('bins-list').replaceChildren(...bins ? collections(bins, today, BINS_LISTED).map(collection => el('li', {},
        el('strong', {}, formatShortDay(noon(collection.day))),
        el('span', {}, capitalize(contents(collection)), collection.isUnsure ? el('span', { class: 'small' }, ' (holiday: may change)') : null))) : []);
    $('bins-set').textContent = bins ? 'Change' : 'Set your bin day';
    if (!bins) {
        if (localStorage.getItem(BINS) === 'no') return;
        const button = el('button', {}, 'When are your bins collected?');
        button.addEventListener('click', openBins);
        $('bins').replaceChildren(el('p', {}, icon('bin'), button));
        return;
    }

    const isAfternoon = now >= atHour(startOfDay(now), 12);
    const { kind, collection } = notice(bins, today, isAfternoon);
    const { day, usual } = collection;
    const what = capitalize(contents(collection));
    const [title, text] = {
        out: ['Bins out tonight', `${what}. Collected from 6 am tomorrow.`],
        tomorrow: ['Bin day tomorrow', `${what}. To put out by 6 am.`],
        today: ['Bin day today', `${what}.`],
        moved: [isAfternoon ? 'No bins tonight' : 'No bins today', `${weekdayOf(usual)}’s collection moves to ${formatDay(noon(day))}, because of the holidays.`],
        later: [],
    }[kind];
    if (title) {
        $('bins-soon').replaceChildren(el('div', { class: 'glance' }, icon('bin'), el('span', { class: 'glance-text' }, el('strong', {}, title), el('span', {}, text, unsureNote(collection)))));
    } else {
        $('bins').replaceChildren(el('p', {}, icon('bin'), el('span', {}, el('strong', {}, `Bins ${formatDay(noon(day))}`), day === usual ? '' : `, not ${weekdayOf(usual)}`, `: ${contents(collection)}.`, unsureNote(collection))));
    }
    const tomorrow = addDays(today, 1);
    const [next] = collections(bins, tomorrow, 1);
    if (next.day === tomorrow) $('tomorrow-bins').replaceChildren(el('p', {}, icon('bin'), el('span', {}, el('strong', {}, 'Bin day'), `, by 6 am: ${contents(next)}.`, unsureNote(next))));
}

const binsLine = (bins, day) => {
    const [next] = bins ? collections(bins, day, 1) : [];
    return next?.day === day ? el('p', { class: 'day-wind' }, icon('bin'), `Bins: ${contents(next)}${next.isUnsure ? ' (holiday: may change)' : ''}`) : null;
};

// Asks for the usual day, then which of the next three collections takes the rubbish
function openBins() {
    const bins = savedBins();
    const today = dateOf(Date.now());
    const choice = (name, value, text, isChecked) => {
        const input = el('input', { type: 'radio', name, value });
        input.checked = isChecked;
        return el('label', {}, input, el('span', {}, text));
    };
    const showDates = (weekday, rubbish) => {
        const next = collections({ weekday, rubbish }, today, 3);
        $('bins-dates').replaceChildren(...next.map(({ day, usual, hasRubbish }) => choice('rubbish', usual, `${formatDay(noon(day))}${day === usual ? '' : ` (not ${weekdayOf(usual)})`}`, !!hasRubbish)),
            choice('rubbish', '', 'I don’t know', !!bins && bins.weekday === weekday && rubbish === null));
        $('bins-rubbish').hidden = false;
    };
    $('bins-weekdays').replaceChildren(...WEEKDAYS.map((name, i) => choice('weekday', i, name, bins?.weekday === i)));
    $('bins-dates').replaceChildren();
    $('bins-rubbish').hidden = true;
    if (bins) showDates(bins.weekday, bins.rubbish);
    const checkForm = () => { $('bins-save').disabled = !$('bins-form').querySelector('[name=rubbish]:checked'); };
    $('bins-weekdays').onchange = ({ target }) => {
        showDates(Number(target.value), null);
        checkForm();
        $('bins-rubbish').scrollIntoView({ block: 'nearest' });
    };
    $('bins-dates').onchange = checkForm;
    checkForm();
    $('bins-council').href = COUNCIL_PAGE;
    $('bins-forget').textContent = bins ? 'Forget my day' : 'Not for me';
    $('bins-dialog').showModal();
}

// answer is the value of the button that closes the dialog
function saveBins(answer) {
    if (answer === 'save') {
        const { weekday, rubbish } = Object.fromEntries(new FormData($('bins-form')));
        localStorage.setItem(BINS, JSON.stringify({ weekday: Number(weekday), rubbish: rubbish || null }));
    }
    if (answer === 'forget') localStorage.setItem(BINS, 'no');
    show();
}

function showWeek(now) {
    const bins = savedBins();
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
            el('p', { class: 'small' }, `Sunrise ${formatTime(sunrise)}, sunset ${formatTime(sunset)}`),
            binsLine(bins, dateOf(from)));
    }));
}

function show() {
    const now = Date.now();
    const [today, tomorrow, end] = days(now, 3);
    $('date').textContent = formatDay(now);
    $('tomorrow-date').textContent = formatDay(tomorrow);
    if (tide) {
        showTide(now);
        showTomorrowTide(tomorrow, end);
        showWeek(now);
    }
    showGlance(now);
    showSun(now);
    showBins(now);
    showFloods();
    showCurrent();
    showWind('wind', today, tomorrow, now);
    showWind('tomorrow-wind', tomorrow, end, null);
    showWeather('weather', now, now + HOURS_SHOWN * HOUR, 'Next 24 hours');
    showWeather('tomorrow-weather', atHour(tomorrow, WAKING[0]), end, 'Tomorrow');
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
    $('bins-set').addEventListener('click', openBins);
    $('bins-form').addEventListener('submit', ({ submitter }) => saveBins(submitter?.value));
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
