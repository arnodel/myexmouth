import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daylight } from '../js/sun.js';
import { MINUTE, startOfDay } from '../js/time.js';

test('sunrise and sunset are within three minutes of the published times, in every season', () => {
    const published = [ // from Open-Meteo
        ['2026-03-20T06:16:14Z', '2026-03-20T18:26:19Z'],
        ['2026-06-21T04:00:42Z', '2026-06-21T20:29:42Z'],
        ['2026-10-25T06:52:45Z', '2026-10-25T17:01:23Z'],
        ['2026-12-30T08:14:00Z', '2026-12-30T16:17:00Z'],
    ].map(times => times.map(Date.parse));
    for (const [sunrise, sunset] of published) {
        const found = daylight(startOfDay(sunrise));
        assert.ok(Math.abs(found.sunrise - sunrise) < 3 * MINUTE, new Date(found.sunrise).toISOString());
        assert.ok(Math.abs(found.sunset - sunset) < 3 * MINUTE, new Date(found.sunset).toISOString());
    }
});

test('it is light about half an hour before sunrise and after sunset, or longer in summer', () => {
    for (let month = 0; month < 12; month++) {
        const { dawn, sunrise, sunset, dusk } = daylight(startOfDay(Date.UTC(2027, month, 21, 12)));
        for (const twilight of [sunrise - dawn, dusk - sunset]) assert.ok(twilight > 30 * MINUTE && twilight < 50 * MINUTE, `${twilight / MINUTE} minutes`);
    }
});
