import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOURCES, activeFloods, refresh, saved } from '../js/live.js';
import { HOUR, MINUTE } from '../js/time.js';

function fakeStorage() {
    const values = new Map();
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

const answer = (data, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => data });

test('answers are kept, and only asked again when they are no longer fresh', async t => {
    const storage = fakeStorage();
    const request = t.mock.method(globalThis, 'fetch', answer({ items: [] }));
    await refresh('floods', 0, storage);
    await refresh('floods', 5 * MINUTE, storage);
    assert.equal(request.mock.callCount(), 1);
    await refresh('floods', 11 * MINUTE, storage);
    assert.equal(request.mock.callCount(), 2);
});

test('a failure keeps the last answer, until it is too old', async t => {
    const storage = fakeStorage();
    t.mock.method(globalThis, 'fetch', answer({ items: [] }));
    await refresh('floods', 0, storage);
    t.mock.method(globalThis, 'fetch', answer({}, false));
    await assert.rejects(refresh('floods', 30 * MINUTE, storage));
    assert.ok(saved('floods', 30 * MINUTE, storage));
    assert.equal(saved('floods', SOURCES.floods.expiry, storage), null);
    assert.ok(SOURCES.floods.expiry <= HOUR);
});

test('an unexpected answer is refused, so that it never means "no warnings"', async t => {
    t.mock.method(globalThis, 'fetch', answer({ error: 'down' }));
    await assert.rejects(refresh('floods', 0, fakeStorage()));
});

test('only the warnings in force are shown, most serious first', () => {
    const items = [{ severityLevel: 3 }, { severityLevel: 4 }, { severityLevel: 1 }];
    assert.deepEqual(activeFloods({ items }).map(item => item.severityLevel), [1, 3]);
});
