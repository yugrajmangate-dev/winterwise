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

```mermaid
flowchart LR
  U[Phone / browser] -->|web app| AMP[AWS Amplify Hosting]
  U -->|POST /plan, /trips| API[API Gateway HTTP API]
  API --> PL[Lambda: plan]
  API --> TR[Lambda: trips]
  API --> RP[Lambda: road reports]
  RP --> DB
  PL & TR --> LOC[Amazon Location Service<br/>routes, OSRM fallback]
  PL & TR --> OM[Open-Meteo forecasts]
  PL & TR --> AW[Airport reports<br/>aviationweather.gov]
  PL & TR --> BR[Amazon Bedrock<br/>plain English + Hindi answer]
  TR --> DB[(DynamoDB: trips)]
  TR --> SCH[EventBridge Scheduler<br/>8 PM evening before,<br/>2 h before start]
  SCH --> RC[Lambda: re-check]
  RC --> DB
  RC --> SES[Amazon SES email]
```

| AWS service | What it does in WinterWise |
|---|---|
| Lambda + API Gateway | Plan a trip, save a trip, re-check it, drivers' road reports |
| Amazon Location Service | Driving route and alternative roads, each planned for fog (OSRM if it fails) |
| Amazon Bedrock | Rewrites the answer in simple English and Hindi; a guard drops any reply that adds numbers or promises safety |
| DynamoDB | Saved trips (deleted 2 days after the trip) and drivers' road reports (deleted after 6 hours), both by TTL |
| EventBridge Scheduler | One-time re-checks at 8 PM the evening before and 2 hours before the start |
| SES | Emails the fresh answer after each re-check |
| Amazon Polly | Reads the answer aloud in Hindi or Indian English (Kajal voice) |
| Amplify Hosting | Hosts the web app |
| AWS SAM | Builds, runs locally (`sam local`) and deploys everything from `template.yaml` |

The fog score and the planner are plain functions in `backend/src/core` with no AWS code, so they are fully unit-tested. Deploy steps: [docs/DEPLOY.md](docs/DEPLOY.md).

## Work on the web app only

No AWS login or backend needed: the page talks to the deployed API.
```bash
git clone https://github.com/yugrajmangate-dev/winterwise && cd winterwise
npm install
npm run dev:web:live      # http://localhost:5173
```
Code is in `frontend/src` (`App.tsx`, `components/`). Make a branch, push, open a pull request.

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
