import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR, days, formatDuration, formatTime, startOfDay } from '../js/time.js';

const iso = time => new Date(time).toISOString();

test('a day starts at midnight in Exmouth, in winter and in summer', () => {
    assert.equal(iso(startOfDay(Date.parse('2026-12-30T12:34:56.789Z'))), '2026-12-30T00:00:00.000Z');
    assert.equal(iso(startOfDay(Date.parse('2026-07-01T23:30:00Z'))), '2026-07-01T23:00:00.000Z');
    assert.equal(iso(startOfDay(Date.parse('2026-07-01T22:30:00Z'))), '2026-06-30T23:00:00.000Z');
});

test('a day starts at midnight when the clocks change', () => {
    assert.equal(iso(startOfDay(Date.parse('2026-03-29T12:00:00Z'))), '2026-03-29T00:00:00.000Z');
    assert.equal(iso(startOfDay(Date.parse('2026-10-25T12:00:00Z'))), '2026-10-24T23:00:00.000Z');
    const spring = days(Date.parse('2026-03-28T12:00:00Z'), 3);
    assert.deepEqual([spring[1] - spring[0], spring[2] - spring[1]], [24 * HOUR, 23 * HOUR]);
    const autumn = days(Date.parse('2026-10-25T12:00:00Z'), 2);
    assert.equal(autumn[1] - autumn[0], 25 * HOUR);
});

test('times are those of Exmouth', () => {
    assert.equal(formatTime(Date.parse('2026-07-01T11:05:00Z')), '12:05');
    assert.equal(formatDuration(65 * 60 * 1000), '1\u00a0h\u00a005');
    assert.equal(formatDuration(59.6 * 60 * 1000), '1\u00a0h\u00a000');
});
