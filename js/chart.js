// Draws the tide of a day, as an SVG
import { HOUR, MINUTE, formatTime } from './time.js';

const HEIGHT = 190;
const TOP = 30; // room for the times of the high waters
const BOTTOM = 44; // for those of the low waters, and the hours
const STEP = 10 * MINUTE;
const LABEL_MARGIN = 22; // pixels
const NARROW = 340; // pixels: too few for a label every three hours
const NOW_GAP = 26; // pixels between the hours and the line of the current time

const NS = 'http://www.w3.org/2000/svg';

function add(parent, name, attributes, text) {
    const element = parent.appendChild(document.createElementNS(NS, name));
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (text !== undefined) element.textContent = text;
    return element;
}

export const formatLevel = level => `${level < 0 ? '−' : '+'}${Math.abs(level).toFixed(1)} m`;

// daylight is { sunrise, sunset }, or null when it is unknown.
export function drawTide(container, tide, { from, to, now, daylight }) {
    const width = Math.max(280, container.clientWidth);
    const turns = tide.turns(from, to);
    const times = [];
    for (let time = from; time < to; time += STEP) times.push(time);
    times.push(to);
    const levels = times.map(time => tide.level(time));
    const [min, max] = [Math.min(...levels), Math.max(...levels)];
    const x = time => (time - from) / (to - from) * width;
    const y = level => TOP + (max - level) / (max - min) * (HEIGHT - TOP - BOTTOM);

    container.replaceChildren();
    const svg = add(container, 'svg', { viewBox: `0 0 ${width} ${HEIGHT}`, role: 'img' });
    svg.setAttribute('aria-label', `Tide today: ${turns.map(({ time, isHigh }) => `${isHigh ? 'high' : 'low'} at ${formatTime(time)}`).join(', ')}`);

    const ground = HEIGHT - 20;
    if (daylight) {
        add(svg, 'rect', { class: 'night', x: 0, y: 0, width: x(daylight.sunrise), height: ground });
        add(svg, 'rect', { class: 'night', x: x(daylight.sunset), y: 0, width: width - x(daylight.sunset), height: ground });
    }
    const points = times.map((time, i) => `${x(time).toFixed(1)} ${y(levels[i]).toFixed(1)}`).join('L');
    add(svg, 'path', { class: 'water', d: `M0 ${ground}L${points}L${width} ${ground}Z` });
    add(svg, 'line', { class: 'grid', x1: 0, x2: width, y1: ground, y2: ground });
    add(svg, 'path', { class: 'curve', d: `M${points}` });

    const interval = (width < NARROW ? 6 : 3) * HOUR;
    for (let time = from + interval; time < to - HOUR; time += interval) {
        if (now !== null && Math.abs(x(time) - x(now)) < NOW_GAP) continue;
        add(svg, 'text', { x: x(time), y: HEIGHT - 5, 'text-anchor': 'middle' }, formatTime(time));
    }
    for (const { time, level, isHigh } of turns) {
        const at = Math.min(width - LABEL_MARGIN, Math.max(LABEL_MARGIN, x(time)));
        add(svg, 'text', { class: 'turn', x: at, y: y(level) + (isHigh ? -9 : 18), 'text-anchor': 'middle' }, formatTime(time));
    }
    if (now !== null) {
        add(svg, 'line', { class: 'now', x1: x(now), x2: x(now), y1: y(tide.level(now)), y2: ground });
        add(svg, 'circle', { class: 'now-dot', cx: x(now), cy: y(tide.level(now)), r: 6 });
        add(svg, 'text', { x: Math.min(width - LABEL_MARGIN, Math.max(LABEL_MARGIN, x(now))), y: HEIGHT - 5, 'text-anchor': 'middle' }, 'Now');
    }
    addPointer(container, svg, { tide, from, to, width, x, y, ground });
}

// Shows the level at any time, under the mouse or the finger
function addPointer(container, svg, { tide, from, to, width, x, y, ground }) {
    const line = add(svg, 'line', { class: 'pointer', y2: ground, visibility: 'hidden' });
    const dot = add(svg, 'circle', { class: 'pointer-dot', r: 5, visibility: 'hidden' });
    const tip = container.appendChild(document.createElement('div'));
    tip.id = 'tide-tip';
    tip.hidden = true;
    const show = isShown => {
        for (const element of [line, dot]) element.setAttribute('visibility', isShown ? 'visible' : 'hidden');
        tip.hidden = !isShown;
    };
    svg.addEventListener('pointermove', event => {
        const box = svg.getBoundingClientRect();
        const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
        const time = Math.round((from + share * (to - from)) / (5 * MINUTE)) * 5 * MINUTE;
        const level = tide.level(time);
        for (const [key, value] of [['x1', x(time)], ['x2', x(time)], ['y1', y(level)]]) line.setAttribute(key, value);
        dot.setAttribute('cx', x(time));
        dot.setAttribute('cy', y(level));
        tip.textContent = `${formatTime(time)} · ${formatLevel(level)}`;
        show(true);
        tip.style.left = `${Math.min(width - tip.offsetWidth - 6, Math.max(6, x(time) - tip.offsetWidth / 2))}px`;
    });
    for (const name of ['pointerleave', 'pointercancel']) svg.addEventListener(name, () => show(false));
}
