// Works out the bin days of a home from its usual day of the week, and from one of its rubbish days.
// Recycling and food waste go every week, and rubbish every three weeks.
//
// Days are texts like '2026-12-31', and settings are { weekday, rubbish }: a day from 0 (Monday) to 4,
// and the usual day of any rubbish collection, before holidays move it, or null when it isn't known.

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
export const COUNCIL_PAGE = 'https://eastdevon.gov.uk/recycling-and-waste/recycling-waste-information/when-is-my-bin-collected/';

// Collections that the council moves, by usual day. To complete by hand when it announces others:
// https://eastdevon.gov.uk/recycling-and-waste/recycling-waste-information/
const MOVED = {
    '2026-12-25': '2026-12-29',
    '2026-12-28': '2026-12-30', '2026-12-29': '2026-12-31', '2026-12-30': '2027-01-02', '2026-12-31': '2027-01-04', '2027-01-01': '2027-01-05',
    '2027-01-04': '2027-01-06', '2027-01-05': '2027-01-07', '2027-01-06': '2027-01-08', '2027-01-07': '2027-01-09', '2027-01-08': '2027-01-11',
    '2027-01-11': '2027-01-12', '2027-01-12': '2027-01-13', '2027-01-13': '2027-01-14', '2027-01-14': '2027-01-15', '2027-01-15': '2027-01-16',
};
// Until this day, we know what holidays change. Later, we can only tell that they might.
const KNOWN_UNTIL = '2027-01-17';

const RUBBISH_WEEKS = 3;
const DAY = 24 * 60 * 60 * 1000;
const numberOf = day => Date.parse(day) / DAY;
const dayOf = number => new Date(number * DAY).toISOString().slice(0, 10);
const weekdayOf = number => (number + 3) % 7; // 1 January 1970 was a Thursday

export const addDays = (day, count) => dayOf(numberOf(day) + count);

// Easter Sunday, by Oudin's method
function easter(year) {
    const golden = year % 19, century = Math.floor(year / 100);
    const h = (century - Math.floor(century / 4) - Math.floor((8 * century + 13) / 25) + 19 * golden + 15) % 30;
    const moon = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - golden) / 11));
    const weekday = (year + Math.floor(year / 4) + moon + 2 - century + Math.floor(century / 4)) % 7;
    return numberOf(`${year}-03-01`) + 27 + moon - weekday;
}

// Bank holidays between Easter and August. Those of Christmas and New Year disturb several weeks.
export function bankHolidays(year) {
    const mondayFrom = day => { const n = numberOf(`${year}-${day}`); return n + (7 - weekdayOf(n)) % 7; };
    return [easter(year) - 2, easter(year) + 1, mondayFrom('05-01'), mondayFrom('05-25'), mondayFrom('08-25')].map(dayOf);
}

// Whether a holiday might move a collection, without the council having said so yet
function isUnsure(day) {
    if (day <= KNOWN_UNTIL) return false;
    const date = day.slice(5);
    if (date >= '12-25' || date <= '01-17') return true;
    const number = numberOf(day);
    return bankHolidays(Number(day.slice(0, 4))).some(holiday => holiday <= day && numberOf(holiday) >= number - weekdayOf(number));
}

export function isValid(settings) {
    return !!settings && settings.weekday in WEEKDAYS
        && (settings.rubbish === null || (/^\d{4}-\d\d-\d\d$/.test(settings.rubbish) && weekdayOf(numberOf(settings.rubbish)) === settings.weekday));
}

// The next collections, from the given day on: { day, usual, hasRubbish, isUnsure }.
// hasRubbish is null when it isn't known.
export function collections({ weekday, rubbish }, from, count) {
    const start = numberOf(from) - 21; // holidays delay collections by several days
    const first = start + (weekday - weekdayOf(start) + 7) % 7;
    return Array.from({ length: count + 5 }, (_, i) => {
        const usual = dayOf(first + 7 * i);
        const weeks = rubbish && (numberOf(usual) - numberOf(rubbish)) / 7;
        return { day: MOVED[usual] ?? usual, usual, hasRubbish: rubbish ? weeks % RUBBISH_WEEKS === 0 : null, isUnsure: isUnsure(usual) };
    }).filter(({ day }) => day >= from).slice(0, count);
}

export const contents = ({ hasRubbish }) => (hasRubbish ? 'recycling, food waste and rubbish'
    : `recycling and food waste${hasRubbish === null ? ', and rubbish if it’s your week' : ''}`);

// What to say today: { kind, collection }. The bins go out the evening before, as they are collected from 6 am.
// 'out': tonight. 'tomorrow', 'today': collected on that day. 'moved': not on the usual day, which is now.
// 'later': nothing to do yet.
export function notice(settings, today, isAfternoon) {
    const tomorrow = addDays(today, 1);
    const [next] = collections(settings, isAfternoon ? tomorrow : today, 1);
    if (next.day === today) return { kind: 'today', collection: next };
    if (next.day === tomorrow) return { kind: isAfternoon ? 'out' : 'tomorrow', collection: next };
    const isMoved = next.usual !== next.day && next.usual === (isAfternoon ? tomorrow : today);
    return { kind: isMoved ? 'moved' : 'later', collection: next };
}
