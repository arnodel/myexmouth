// Predicts the tide from the waves in tides.json, without any connection. See tides.go.
import { HOUR, MINUTE } from './time.js';

const STEP = 6 * MINUTE;
const MIN_RANGE = 0.2; // metres: a smaller change is a pause of the tide, and not a turn

export class Tide {
    constructor({ epoch, mean, waves }) {
        this.epoch = Date.parse(epoch);
        this.mean = mean;
        this.waves = waves.map(({ speed, cos, sin }) => ({ speed: speed * Math.PI / 180 / HOUR, cos, sin }));
    }

    // Metres above the average level of the sea
    level(time) {
        const elapsed = time - this.epoch;
        return this.waves.reduce((sum, { speed, cos, sin }) => sum + cos * Math.cos(speed * elapsed) + sin * Math.sin(speed * elapsed), 0);
    }

    // The high and low waters between two times: { time, level, isHigh }
    turns(from, to) {
        const found = [];
        const start = from - 12 * HOUR; // so that the small changes near the ends are recognised too
        const end = to + 12 * HOUR;
        let [before, here] = [this.level(start - STEP), this.level(start)];
        for (let time = start; time <= end; time += STEP) {
            const after = this.level(time + STEP);
            if ((here > before) !== (after > here)) this.#add(found, this.#refine(time, before, here, after));
            [before, here] = [here, after];
        }
        return found.filter(({ time }) => time >= from && time < to);
    }

    // Between two readings, the curve is close to a parabola.
    #refine(time, before, here, after) {
        const exact = time + STEP * (before - after) / (2 * (before - 2 * here + after));
        return { time: exact, level: this.level(exact), isHigh: here > before };
    }

    #add(found, turn) {
        const last = found.at(-1);
        if (last && Math.abs(last.level - turn.level) < MIN_RANGE) found.pop(); // both are part of a pause
        else if (last && last.isHigh === turn.isHigh) {
            if ((turn.level > last.level) === turn.isHigh) found[found.length - 1] = turn;
        } else found.push(turn);
    }
}
