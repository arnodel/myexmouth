// Puts the weather codes of the forecasts (WMO) into words and icons, and the wind too.

const KINDS = [
    [[0], 'Clear', 'sun'],
    [[1], 'Mostly clear', 'sun'],
    [[2], 'Partly cloudy', 'partly'],
    [[3], 'Cloudy', 'cloud'],
    [[45, 48], 'Fog', 'fog'],
    [[51, 53, 55, 56, 57], 'Drizzle', 'rain'],
    [[61, 66], 'Light rain', 'rain'],
    [[63], 'Rain', 'rain'],
    [[65, 67], 'Heavy rain', 'rain'],
    [[71, 73, 75, 77, 85, 86], 'Snow', 'snow'],
    [[80, 81], 'Showers', 'rain'],
    [[82], 'Heavy showers', 'rain'],
    [[95, 96, 99], 'Thunderstorm', 'storm'],
];

const NIGHT_ICONS = { sun: 'moon', partly: 'partly-night' };
const DIRECTIONS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

export function describeWeather(code, isDay = true) {
    const [, text, icon] = KINDS.find(([codes]) => codes.includes(code)) || [null, 'Unknown', 'cloud'];
    return { text, icon: isDay ? icon : NIGHT_ICONS[icon] || icon };
}

// Where the wind comes from
export const windDirection = degrees => DIRECTIONS[Math.round(degrees / 45) % 8];
