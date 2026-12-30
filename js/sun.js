// Sunrise and sunset in Exmouth, worked out without any connection
import { HOUR } from './time.js';

const LATITUDE = 50.617;
const LONGITUDE = -3.408;
const HORIZON = -0.833; // degrees: the top of the sun, seen through the air, which bends the light
const TWILIGHT = -6; // degrees: before the morning and after the evening "civil twilight", one needs a torch

const DAY = 24 * HOUR;
const J2000 = Date.parse('2000-01-01T12:00:00Z');
const RADIANS = Math.PI / 180;
const sin = degrees => Math.sin(degrees * RADIANS);
const cos = degrees => Math.cos(degrees * RADIANS);

// The sun is up from sunrise to sunset, and it is light enough to walk from dawn to dusk. day is the
// start of the day. See https://en.wikipedia.org/wiki/Sunrise_equation
export function daylight(day) {
    const noon = Math.round((day + DAY / 2 - J2000) / DAY) - LONGITUDE / 360; // days since J2000, by the sun
    const anomaly = 357.5291 + 0.98560028 * noon;
    const center = 1.9148 * sin(anomaly) + 0.02 * sin(2 * anomaly) + 0.0003 * sin(3 * anomaly);
    const longitude = anomaly + center + 180 + 102.9372;
    const transit = noon + 0.0053 * sin(anomaly) - 0.0069 * sin(2 * longitude);
    const sinDeclination = sin(longitude) * sin(23.4397);
    const cosDeclination = Math.sqrt(1 - sinDeclination ** 2);
    const halfDay = height => Math.acos((sin(height) - sin(LATITUDE) * sinDeclination) / (cos(LATITUDE) * cosDeclination)) / RADIANS / 360;
    const at = days => J2000 + days * DAY;
    return {
        dawn: at(transit - halfDay(TWILIGHT)), sunrise: at(transit - halfDay(HORIZON)),
        sunset: at(transit + halfDay(HORIZON)), dusk: at(transit + halfDay(TWILIGHT)),
    };
}
