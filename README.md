# WinterWise

**When should we leave?** WinterWise tells a family driving a foggy highway in December the safest time to start, and warns them the evening before if that changes.

Built for Winter Hacks (WeMakeDevs × AWS Builder Center), December 17–20, 2026, by team Yuga.

> Work in progress. See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

## Why

- Fog and mist crashes killed about 14,600 people on Indian roads in 2023 (MoRTH data as reported in the press).
- Fog is patchy: on the night of Dec 15–16, 2026, Lucknow airport reported 200 m visibility while Delhi reported 1,500 m.
- Global weather models' "visibility" output misses most of this fog. WinterWise uses a transparent fog-risk score built from what models do get right (temperature/dew-point gap, humidity, calm wind, time of night) plus live airport reports.

## How accurate is it?

Tested on last winter (Dec 2025 – Jan 2026) at 5 north-Indian airports, using forecasts made one day ahead ([full results](docs/BACKTEST.md)):

- The weather model's own visibility output **never** forecast fog under 1 km in 1,228 foggy hours.
- WinterWise's **high** risk level **caught 85% of fog hours**; one in three high warnings did not turn into fog at the airport.

## How it works

1. Enter from, to and your planned start time.
2. WinterWise gets the route, samples a point about every 15 km, and fetches the hourly forecast for each point.
3. For every start time in the next hours it works out when you would pass each point and how many km you would drive in high or medium fog risk.
4. It recommends the start time with the least fog driving, explains why, and says how sure it is. It never says "safe".

## Architecture

See [docs/PLAN.md](docs/PLAN.md) section 4. AWS: Lambda, API Gateway, DynamoDB, EventBridge Scheduler, SES, Bedrock, Amazon Location, Amplify; built and run with AWS SAM.

## Run locally

Requirements: Node.js 22+, AWS SAM CLI, a Docker engine (for `sam local`).

```bash
npm install
npm test
npm run dev:api      # local API on http://localhost:3001
npm run dev:web      # web app on http://localhost:5173
```

## Data sources

- Forecasts: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- Live airport reports: [aviationweather.gov](https://aviationweather.gov/data/api/)
- Past airport reports for the accuracy check: [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/)
- Routes: [OSRM](https://project-osrm.org/) during development
- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors

## License

MIT
