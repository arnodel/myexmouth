import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { arrowAngle, describeWeather, describeWind, windDirection } from '../js/weather.js';

test('every weather code has words, and an icon that exists', () => {
    const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    for (const code of [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) {
        for (const isDay of [true, false]) {
            const { text, icon } = describeWeather(code, isDay);
            assert.notEqual(text, 'Unknown', code);
            assert.ok(page.includes(`id="icon-${icon}"`), icon);
        }
    }
});

test('the wind has a name in every direction', () => {
    assert.deepEqual([0, 22, 23, 236, 359].map(windDirection), ['north', 'north', 'north-east', 'south-west', 'north']);
});

test('the arrow shows where the wind blows to', () => {
    assert.deepEqual([0, 90, 270].map(arrowAngle), [180, 270, 90]);
});

test('the force of the wind follows the Beaufort scale', () => {
    assert.deepEqual([0, 0.4, 7.4, 7.6, 24, 31.6, 46, 90].map(describeWind),
        ['Calm', 'Calm', 'Light breeze', 'Gentle breeze', 'Fresh breeze', 'Near gale', 'Gale', 'Hurricane force']);
});
