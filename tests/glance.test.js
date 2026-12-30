import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feelWords, partsLeft, partsOf, sumUp, windWords } from '../js/glance.js';
import { formatTime, startOfDay } from '../js/time.js';

const hour = changes => ({ code: 3, isDay: true, temperature: 9, feels: 6, rain: 0, gust: 20, ...changes });

test('the parts of a day follow the clocks, also when they change', () => {
    for (const day of ['2026-12-30', '2026-03-29', '2026-10-25', '2026-07-01']) {
        const parts = partsOf(startOfDay(Date.parse(`${day}T12:00:00Z`)));
        assert.deepEqual(parts.map(({ from, to }) => `${formatTime(from)}-${formatTime(to)}`), ['06:00-12:00', '12:00-18:00', '18:00-23:00'], day);
    }
});

test('only what is left of the day is shown', () => {
    const names = time => partsLeft(startOfDay(Date.parse(time)), Date.parse(time)).map(({ name, isStarted }) => name + (isStarted ? ' started' : ''));
    assert.deepEqual(names('2026-12-30T03:00:00Z'), ['morning', 'afternoon', 'evening']);
    assert.deepEqual(names('2026-12-30T08:00:00Z'), ['morning started', 'afternoon', 'evening']);
    assert.deepEqual(names('2026-12-30T11:00:00Z'), ['afternoon', 'evening']);
    assert.deepEqual(names('2026-12-30T22:00:00Z'), []);
});

test('a dry sky is the most common one', () => {
    const summary = sumUp([hour({ code: 0 }), hour({ code: 0, temperature: 11 }), hour({ gust: 37 })]);
    assert.deepEqual(summary, { icon: 'sun', sky: 'Sunny', temperature: 11, wind: 'Windy', feel: 'cold' });
    assert.equal(sumUp([hour({ code: 0, isDay: false })]).sky, 'Clear');
});

test('rain is never left out', () => {
    assert.equal(sumUp([hour(), hour({ code: 63, rain: 80 }), hour()]).sky, 'Rain likely');
    assert.equal(sumUp([hour(), hour({ rain: 80 })]).icon, 'rain');
    assert.equal(sumUp([hour(), hour({ rain: 40 })]).sky, 'Cloudy, might rain');
    assert.equal(sumUp([hour(), hour({ code: 61, rain: 10 })]).sky, 'Cloudy, might rain');
    assert.equal(sumUp([hour({ code: 61, rain: 40 })]).sky, 'Cloudy, might rain');
});

test('every wind and temperature has words', () => {
    assert.deepEqual([0, 15, 34.6, 45, 90].map(windWords), ['Hardly any wind', 'Light wind', 'Windy', 'Very windy', 'Stormy']);
    assert.deepEqual([-8, 1.4, 2, 8, 13, 19, 30].map(feelWords), ['very cold', 'very cold', 'cold', 'cool', 'mild', 'warm', 'hot']);
});
