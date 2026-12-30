import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Tide } from '../js/tide.js';
import { HOUR, MINUTE } from '../js/time.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const tide = new Tide(JSON.parse(read('tides.json')));

test('high and low waters alternate, about six hours apart, all year', () => {
    const from = Date.parse('2027-01-01T00:00:00Z');
    const turns = tide.turns(from, from + 365 * 24 * HOUR);
    assert.ok(Math.abs(turns.length - 1411) <= 2, `${turns.length} turns`);
    for (let i = 1; i < turns.length; i++) {
        assert.notEqual(turns[i].isHigh, turns[i - 1].isHigh);
        assert.equal(turns[i].isHigh, turns[i].level > turns[i - 1].level);
        const gap = (turns[i].time - turns[i - 1].time) / HOUR;
        assert.ok(gap > 4 && gap < 8.5, `${gap} hours before ${new Date(turns[i].time).toISOString()}`);
    }
});

test('the same turns are found whatever the period asked for', () => {
    const from = Date.parse('2027-02-10T00:00:00Z');
    const whole = tide.turns(from, from + 48 * HOUR).map(({ time }) => Math.round(time / MINUTE));
    const parts = [0, 24].flatMap(h => tide.turns(from + h * HOUR, from + (h + 24) * HOUR)).map(({ time }) => Math.round(time / MINUTE));
    assert.deepEqual(parts, whole);
});

test('the levels match the readings of the gauge', () => {
    const { mean } = JSON.parse(read('tides.json'));
    const errors = read('gauge.csv').trim().split('\n').map(line => line.split(','))
        .filter(([, level]) => level > -1.42) // see gaugeFloor in tides.go
        .map(([time, level]) => tide.level(Date.parse(time)) + mean - level);
    const rms = Math.sqrt(errors.reduce((sum, error) => sum + error * error, 0) / errors.length);
    assert.ok(errors.length > 5000 && rms < 0.2, `${rms} m`);
});
