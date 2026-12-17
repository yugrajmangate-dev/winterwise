# Project status

Last updated: 2026-12-17, 09:20 IST

## Done (Dec 17)
- Repo, docs and plan (`docs/PLAN.md`).
- **Fog-risk score** (`backend/src/core/fogRisk.ts`): temperature/dew-point gap, humidity, wind, hour, model fog flag; tested on real Dec 16 airport cases (Lucknow, Agra, Delhi correct; Amritsar medium where fog was seen).
- **Departure planner** (`core/planner.ts`): compares start times every 30 min from 2 h before to 8 h after the plan; km in high/medium risk per start; best start with a small penalty for moving far from the plan; live airport reports override the next 90 minutes; confidence level.
- **Answer text** in English and Hindi (`core/explain.ts`), never says "safe".
- **API**: `POST /plan`, `GET /places`; adapters for OSRM routes, Open-Meteo forecasts and geocoding, aviationweather.gov airport reports.
- **AWS SAM template** (HTTP API + 2 Lambdas, Node 22, arm64). `sam build` and `sam local start-api` tested in Lambda containers.
- **Web app** (React, Vite, Tailwind, MapLibre): trip form with presets and place search, answer card with EN/हिंदी toggle and confidence, start-time chart + slider, route coloured by fog risk, live airport visibility markers. Checked in Chrome with real data (Delhi → Agra, Dec 18 5 AM: plan 189 km in fog, best 8:30 AM with 0 km).
- 43 backend tests pass; backend and frontend type-check; frontend builds.

## Next
1. Backtest against last winter's airport reports (accuracy numbers for README and video).
2. Save trip + evening re-check: DynamoDB, EventBridge Scheduler, SES (works locally with DynamoDB Local; email needs the AWS account).
3. Bedrock explanation adapter (switches on when the AWS account is ready; template stays as fallback).
4. Deploy: `sam deploy` for the API, Amplify Hosting for the web app.
5. UI polish (teammate), mobile layout check, loading skeletons.

## Waiting on
- Team AWS account (teammate is creating it). Until then everything runs locally.

## Known issues
- The "★ best" marker on the chart sits close to the chart title on tall bars.
- Web bundle is 1.3 MB (MapLibre); fine for the demo, could be split later.
- OSRM public server is for light use only; Amazon Location is planned for the deployed version.
