import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bankHolidays, collections, contents, isValid, notice } from '../js/bins.js';

const THURSDAY = { weekday: 3, rubbish: '2026-12-17' };
const list = (settings, from, count) => collections(settings, from, count).map(({ day, hasRubbish }) => day.slice(5) + (hasRubbish ? ' rubbish' : ''));

// Copied from the council's calendars on 30 December 2026
test('the days are those of the council', () => {
    assert.deepEqual(list(THURSDAY, '2026-12-03', 17), ['12-03', '12-10', '12-17 rubbish', '12-24', '01-04', '01-09 rubbish', '01-15', '01-21', '01-28 rubbish',
        '02-04', '02-11', '02-18 rubbish', '02-25', '03-04', '03-11 rubbish', '03-18', '03-25']);
    assert.deepEqual(list({ weekday: 1, rubbish: '2026-12-01' }, '2026-12-01', 16), ['12-01 rubbish', '12-08', '12-15', '12-22 rubbish', '12-31', '01-07', '01-13 rubbish', '01-19', '01-26',
        '02-02 rubbish', '02-09', '02-16', '02-23 rubbish', '03-02', '03-09', '03-16 rubbish']);
    assert.deepEqual(list({ weekday: 3, rubbish: '2026-12-24' }, '2026-12-24', 7).filter(day => day.includes('rubbish')), ['12-24 rubbish', '01-15 rubbish', '02-04 rubbish']);
});

test('any rubbish day gives the same weeks', () => {
    for (const rubbish of ['2026-11-26', '2027-01-07', '2027-06-24']) assert.deepEqual(list({ weekday: 3, rubbish }, '2026-12-30', 30), list(THURSDAY, '2026-12-30', 30));
});

test('no collection is lost or doubled, whatever the day of the week', () => {
    for (let weekday = 0; weekday < 5; weekday++) {
        const all = collections({ weekday, rubbish: null }, '2026-12-14', 60);
        assert.equal(new Set(all.map(({ day }) => day)).size, 60);
        for (let i = 1; i < all.length; i++) assert.ok(all[i].day > all[i - 1].day);
        for (const { day } of all) assert.equal(collections({ weekday, rubbish: null }, day, 1)[0].day, day);
    }
});

test('the bank holidays are those of GOV.UK', () => {
    assert.deepEqual(bankHolidays(2026), ['2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31']);
    assert.deepEqual(bankHolidays(2027), ['2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30']);
    assert.deepEqual(bankHolidays(2028), ['2028-04-14', '2028-04-17', '2028-05-01', '2028-05-29', '2028-08-28']);
});

test('a holiday that the council has not announced yet makes the day unsure', () => {
    const unsure = weekday => collections({ weekday, rubbish: null }, '2026-12-30', 58).filter(({ isUnsure }) => isUnsure).map(({ usual }) => usual);
    assert.deepEqual(unsure(3), ['2027-04-01', '2027-05-06', '2027-06-03', '2027-09-02', '2027-12-30', '2028-01-06', '2028-01-13'], 'Thursday');
    assert.equal(unsure(4)[0], '2027-03-26', 'Good Friday');
    assert.equal(unsure(0)[0], '2027-03-29', 'Easter Monday');
});

test('what to say depends on the time', () => {
    const say = (today, isAfternoon) => { const { kind, collection } = notice(THURSDAY, today, isAfternoon); return `${kind} ${collection.day}`; };
    assert.equal(say('2027-01-20', false), 'tomorrow 2027-01-21');
    assert.equal(say('2027-01-20', true), 'out 2027-01-21');
    assert.equal(say('2027-01-21', false), 'today 2027-01-21');
    assert.equal(say('2027-01-21', true), 'later 2027-01-28');
    // Moved from Thursday 31 December to Monday 4 January
    assert.equal(say('2026-12-30', false), 'later 2027-01-04');
    assert.equal(say('2026-12-30', true), 'moved 2027-01-04');
    assert.equal(say('2026-12-31', false), 'moved 2027-01-04');
    assert.equal(say('2026-12-31', true), 'later 2027-01-04');
    assert.equal(say('2027-01-03', true), 'out 2027-01-04');
});

test('the rubbish is mentioned when it goes, or when it might', () => {
    assert.deepEqual([true, false, null].map(hasRubbish => contents({ hasRubbish })), ['recycling, food waste and rubbish', 'recycling and food waste', 'recycling and food waste, and rubbish if it’s your week']);
});

test('settings that make no sense are refused', () => {
    assert.ok(isValid(THURSDAY));
    assert.ok(isValid({ weekday: 0, rubbish: null }));
    for (const settings of [null, {}, { weekday: 5, rubbish: null }, { weekday: 2, rubbish: '2026-12-17' }, { weekday: 3, rubbish: 'x' }, { weekday: 3 }]) assert.ok(!isValid(settings), JSON.stringify(settings));
});
