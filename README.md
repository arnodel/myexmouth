# MyExmouth

<https://arnodel.github.io/myexmouth/>

Tides, weather and useful things for people who live in Exmouth, or visit it.

- See whether the tide is coming in or going out, and when it turns, even without a connection
- The rest of the day in a few words: sky, wind, how cold it feels, and tide
- The same for tomorrow. From 5 pm, tomorrow morning is on the first screen too
- In detail, further down: speed, gusts and direction of the wind, hourly weather, height of the tide
- Sunrise, sunset, and when it is light enough for a walk, also without a connection
- Weather for the next hours, temperature of the sea, height of the waves
- Flood warnings within 8 km
- Tides, wind, daylight and weather for the week
- Bin days: what to put out tonight, and the collections that holidays move. Nobody sees the day that people choose
- Links for trains, buses, bins, bathing water, events and emergencies
- Install it on a phone: a card on the first screen offers it, where it is possible

It is built like [Ci-gît](https://github.com/arnodel/ci-git): a static site, with no build step, no dependencies, no server and no accounts.

## Running it

    python3 -m http.server 8000

Then open <http://localhost:8000>. There, the app is not kept offline, so that changes show up at once. To
try it offline, use port 8191.

## Code

| File | Role |
| --- | --- |
| `js/app.js` | User interface |
| `js/tide.js` | Predicts the tide from `tides.json` |
| `js/sun.js` | Works out sunrise and sunset, within about two minutes |
| `js/chart.js` | Draws the tide and the wind of the day |
| `js/glance.js` | Sums up the parts of a day in a few words |
| `js/live.js` | Weather, sea and flood warnings, and how long the last answers can be trusted |
| `js/bins.js` | Works out the bin days, with the holiday changes to complete by hand |
| `js/weather.js` | Puts the weather and the wind into words and icons |
| `js/links.js` | The "Useful" tab, edited by hand |
| `js/time.js` | Dates and times in Exmouth, wherever the user is |
| `js/offline.js`, `sw.js` | Installation, offline use and new versions |
| `*.go` | Scripts generating `gauge.csv` and `tides.json` |

## Tides

There is no free source of official predictions that a static site can use, so the app makes its own.
`tides.go` finds the waves that make up the tide in the readings of the Environment Agency's gauge at Exmouth.

    go run . gauge              # adds the last four weeks to gauge.csv
    go run . gauge 2026-03-20   # adds a day of the past year, from the archive (60 MB per day)
    go run . tides              # tides.json, from gauge.csv

`go test -v ./...` predicts days that were left out, and shows the differences: usually less than 15 minutes for
high waters, and 30 for low waters. A storm surge can shift the times further, and raise the sea by 30 cm or more.

- The gauge can't measure below about -1.45 m, so the lowest low waters are extrapolated.
- Heights are relative to the average sea level, and not to the chart datum of printed tide tables.
- Run `gauge` every month or so, and `tides` once a year, as the tide slowly changes over 18.6 years.

## Bin days

East Devon District Council has no API for them. The app asks for the usual day and for one rubbish day, and works out
the others. When the council announces how a holiday moves the collections, add it to `MOVED` in `js/bins.js`, and move
`KNOWN_UNTIL` forward if it is about Christmas. Until then, the app says that the holiday might change the day.

## Releasing

    npm run stamp

Run it after changing any file of the app, as the last step before a commit: it is how the people who already have
the app get the new version. A test fails if it was forgotten. Then push to `main`: GitHub runs the tests, and
publishes the site if they pass. The repository's Pages must be set to deploy from GitHub Actions.

## Tests

    npm test        # needs Node.js 22 or later, no dependencies to install
    go test ./...

## Sources

Weather and sea: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use). Flood warnings and
tide gauge: Environment Agency, [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
