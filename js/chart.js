// Draws the tide and the wind of a day, as SVGs that share the same scale of time
import { HOUR, MINUTE, formatAbout, formatTime } from './time.js';
import { arrowAngle, windDirection } from './weather.js';

const AXIS = 20; // pixels below the ground, for the hours
const LABEL_MARGIN = 22; // pixels
const NARROW = 340; // pixels: too few for a label every three hours
const NOW_GAP = 26; // pixels between the hours and the line of the current time

const TIDE_HEIGHT = 190;
const TIDE_TOP = 30; // room for the times of the high waters
const TIDE_BOTTOM = 44; // for those of the low waters, and the hours
const TIDE_STEP = 10 * MINUTE;

const WIND_HEIGHT = 170;
const WIND_TOP = 38; // room for the arrows
const MIN_SCALE = 30; // mph: calm days have to look calm
const GRID_STEP = 10; // mph
const ARROW = 'M0 7V-6M-4.500 -1.500L0 -6.500L4.500 -1.500'; // pointing up

const NS = 'http://www.w3.org/2000/svg';

function add(parent, name, attributes, text) {
    const element = parent.appendChild(document.createElementNS(NS, name));
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (text !== undefined) element.textContent = text;
    return element;
}

export const formatLevel = level => `${level < 0 ? '−' : '+'}${Math.abs(level).toFixed(1)} m`;

// An empty chart, with the night. now is null when it is another day. daylight is { sunrise, sunset }.
function createChart(container, { from, to, now, daylight }, height, label) {
    const width = Math.max(280, container.clientWidth);
    const ground = height - AXIS;
    const x = time => (time - from) / (to - from) * width;
    const inside = position => Math.min(width - LABEL_MARGIN, Math.max(LABEL_MARGIN, position));
    container.replaceChildren();
    const svg = add(container, 'svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': label });
    add(svg, 'rect', { class: 'night', x: 0, y: 0, width: x(daylight.sunrise), height: ground });
    add(svg, 'rect', { class: 'night', x: x(daylight.sunset), y: 0, width: width - x(daylight.sunset), height: ground });
    const ticks = [];
    const interval = (width < NARROW ? 6 : 3) * HOUR;
    for (let time = from + interval; time < to - HOUR; time += interval) ticks.push(time);
    return { container, svg, from, to, now, width, height, ground, x, inside, ticks };
}

function addHours({ svg, now, width, height, ground, x, inside, ticks }) {
    add(svg, 'line', { class: 'grid', x1: 0, x2: width, y1: ground, y2: ground });
    for (const time of ticks) {
        if (now !== null && Math.abs(x(time) - x(now)) < NOW_GAP) continue;
        add(svg, 'text', { x: x(time), y: height - 5, 'text-anchor': 'middle' }, formatTime(time));
    }
    if (now !== null) add(svg, 'text', { x: inside(x(now)), y: height - 5, 'text-anchor': 'middle' }, 'Now');
}

function addNow({ svg, now, ground, x }, y) {
    add(svg, 'line', { class: 'now', x1: x(now), x2: x(now), y1: y, y2: ground });
    add(svg, 'circle', { class: 'now-dot', cx: x(now), cy: y, r: 6 });
}

// Shows what happens at any time, under the mouse or the finger. read gives, for a time,
// the closest time with a value, its height on the chart, and a text.
function addPointer({ container, svg, from, to, width, ground, x }, read) {
    const line = add(svg, 'line', { class: 'pointer', y2: ground, visibility: 'hidden' });
    const dot = add(svg, 'circle', { class: 'pointer-dot', r: 5, visibility: 'hidden' });
    const tip = container.appendChild(document.createElement('div'));
    tip.className = 'tip';
    tip.hidden = true;
    const show = isShown => {
        for (const element of [line, dot]) element.setAttribute('visibility', isShown ? 'visible' : 'hidden');
        tip.hidden = !isShown;
    };
    svg.addEventListener('pointermove', event => {
        const box = svg.getBoundingClientRect();
        const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
        const { time, y, text } = read(from + share * (to - from));
        for (const [key, value] of [['x1', x(time)], ['x2', x(time)], ['y1', y]]) line.setAttribute(key, value);
        dot.setAttribute('cx', x(time));
        dot.setAttribute('cy', y);
        tip.textContent = text;
        show(true);
        tip.style.left = `${Math.min(width - tip.offsetWidth - 6, Math.max(6, x(time) - tip.offsetWidth / 2))}px`;
    });
    for (const name of ['pointerleave', 'pointercancel']) svg.addEventListener(name, () => show(false));
}

const pathOf = points => points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

// day is { from, to, now, daylight }
export function drawTide(container, tide, day) {
    const { from, to, now } = day;
    const turns = tide.turns(from, to);
    const times = [];
    for (let time = from; time < to; time += TIDE_STEP) times.push(time);
    times.push(to);
    const levels = times.map(time => tide.level(time));
    const [min, max] = [Math.min(...levels), Math.max(...levels)];
    const y = level => TIDE_TOP + (max - level) / (max - min) * (TIDE_HEIGHT - TIDE_TOP - TIDE_BOTTOM);

    const chart = createChart(container, day, TIDE_HEIGHT, `Tide: ${turns.map(({ time, isHigh }) => `${isHigh ? 'high' : 'low'} around ${formatAbout(time)}`).join(', ')}`);
    const { svg, width, ground, x, inside } = chart;
    const curve = pathOf(times.map((time, i) => [x(time), y(levels[i])]));
    add(svg, 'path', { class: 'water', d: `M0 ${ground}L${curve}L${width} ${ground}Z` });
    add(svg, 'path', { class: 'curve', d: `M${curve}` });
    addHours(chart);
    for (const { time, level, isHigh } of turns) {
        add(svg, 'text', { class: 'value', x: inside(x(time)), y: y(level) + (isHigh ? -9 : 18), 'text-anchor': 'middle' }, formatAbout(time));
    }
    if (now !== null) addNow(chart, y(tide.level(now)));
    addPointer(chart, moment => {
        const time = Math.round(moment / (5 * MINUTE)) * 5 * MINUTE;
        const level = tide.level(time);
        return { time, y: y(level), text: `${formatTime(time)} · ${formatLevel(level)}` };
    });
}

// hours is a list of { time, speed, gust, direction }, in mph and degrees, that covers the day.
export function drawWind(container, hours, day) {
    const strongest = hours.reduce((best, hour) => (hour.gust > best.gust ? hour : best));
    const top = Math.max(MIN_SCALE, Math.ceil(strongest.gust / GRID_STEP) * GRID_STEP);
    const y = speed => WIND_TOP + (1 - speed / top) * (WIND_HEIGHT - WIND_TOP - AXIS);
    const closest = moment => hours.reduce((best, hour) => (Math.abs(hour.time - moment) < Math.abs(best.time - moment) ? hour : best));

    const chart = createChart(container, day, WIND_HEIGHT, `Wind: gusts up to ${Math.round(strongest.gust)} mph, around ${formatTime(strongest.time)}`);
    const { svg, width, x, inside, ticks } = chart;
    for (let speed = GRID_STEP; speed <= top; speed += GRID_STEP) {
        add(svg, 'line', { class: 'grid', x1: 0, x2: width, y1: y(speed), y2: y(speed) });
        add(svg, 'text', { x: 6, y: y(speed) - 4 }, speed === top ? `${speed} mph` : speed);
    }
    const speeds = hours.map(({ time, speed }) => [x(time), y(speed)]);
    const gusts = hours.map(({ time, gust }) => [x(time), y(gust)]);
    add(svg, 'path', { class: 'gusts', d: `M${pathOf(gusts)}L${pathOf([...speeds].reverse())}Z` });
    add(svg, 'path', { class: 'wind', d: `M${pathOf(speeds)}` });
    addHours(chart);
    for (const time of ticks) add(svg, 'path', { class: 'arrow', d: ARROW, transform: `translate(${x(time)} 13) rotate(${arrowAngle(closest(time).direction)})` });
    add(svg, 'text', { class: 'value', x: inside(x(strongest.time)), y: y(strongest.gust) - 5, 'text-anchor': 'middle' }, Math.round(strongest.gust));

    if (day.now !== null) {
        const next = hours.findIndex(({ time }) => time > day.now);
        const [before, after] = [hours[next - 1], hours[next]];
        addNow(chart, y(before.speed + (after.speed - before.speed) * (day.now - before.time) / (after.time - before.time)));
    }
    addPointer(chart, moment => {
        const { time, speed, gust, direction } = closest(moment);
        return { time, y: y(speed), text: `${formatTime(time)} · ${Math.round(speed)} mph, gusts ${Math.round(gust)}, ${windDirection(direction)}` };
    });
}
