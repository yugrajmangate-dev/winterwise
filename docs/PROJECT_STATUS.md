# Project status

Last updated: 2026-12-17, 18:30 IST

## Done (Dec 17)
- Repo, docs and plan (`docs/PLAN.md`).
- **Fog-risk score** (`backend/src/core/fogRisk.ts`): temperature/dew-point gap, humidity, wind, hour, model fog flag; tested on real Dec 16 airport cases (Lucknow, Agra, Delhi correct; Amritsar medium where fog was seen).
- **Departure planner** (`core/planner.ts`): compares start times every 30 min from 2 h before to 8 h after the plan; km in high/medium risk per start; best start with a small penalty for moving far from the plan; live airport reports override the next 90 minutes; confidence level.
- **Answer text** in English and Hindi (`core/explain.ts`), never says "safe".
- **API**: `POST /plan`, `GET /places`; adapters for OSRM routes, Open-Meteo forecasts and geocoding, aviationweather.gov airport reports.
- **AWS SAM template** (HTTP API + 2 Lambdas, Node 22, arm64). `sam build` and `sam local start-api` tested in Lambda containers.
- **Web app** (React, Vite, Tailwind, MapLibre): trip form with presets and place search, answer card with EN/हिंदी toggle and confidence, start-time chart + slider, route coloured by fog risk, live airport visibility markers. Checked in Chrome with real data (Delhi → Agra, Dec 18 5 AM: plan 189 km in fog, best 8:30 AM with 0 km).
- **Accuracy check** on last winter (`scripts/backtest.ts`, `docs/BACKTEST.md`): with day-ahead forecasts at 5 airports, model visibility caught 0% of 1,228 fog hours; WinterWise "high" caught 85% (one in three high warnings wrong).
- **Fog-spell hint**: fog at the nearest airport the previous morning adds 15 points (a clear morning takes 15 away), read live from the last 36 h of airport reports.
- **Bedrock answer rewrite** (`adapters/bedrock.ts`), off until `BEDROCK_MODEL_ID` is set; guarded so the model cannot add numbers or promise safety (falls back to the template).
- **Saved trips** (`service/trips.ts`): `POST /trips`, `GET /trips/{id}`, `POST /trips/{id}/recheck` (max once per 10 min); EventBridge Scheduler one-time re-checks at 8 PM the evening before and 2 h before; SES email with the fresh answer. Local stand-ins log instead. DynamoDB store tested against DynamoDB Local.
- SAM template now has the DynamoDB table (with TTL), trips and re-check functions, the Scheduler role, Bedrock and SES permissions. `sam validate --lint` and `sam build` pass; functions run in local Lambda containers.
- Web app: "Remind me" card, saved-trip view via `?trip=<id>`, "Check again now". Checked in Chrome.
- Forecast cache per 0.1° cell (30 min) and airport cache per area (10 min): repeat plan 1.6 s → 0.3 s.
- Amazon Location Service routes (`ROUTE_PROVIDER=amazon`, default in the SAM template) with OSRM fallback.
- Deploy config: `samconfig.toml` (Mumbai), `amplify.yml`, `docs/DEPLOY.md`. README has the architecture diagram.
- **Deployed on AWS (Mumbai), Dec 17 15:30 IST.** Web: https://main.d3om0hsjsj0yo0.amplifyapp.com (Amplify Hosting, manual deploy). API: https://9zfvpr9h9j.execute-api.ap-south-1.amazonaws.com. Verified live: plan (routes from Amazon Location Service), places, save trip (DynamoDB item + 2 EventBridge schedules created), re-check Lambda invoked directly.
- Fixed MapLibre worker in the production build (`setWorkerUrl` with Vite `?url`).
- Re-check email redesigned (matches the site, fog strips, Hindi, one-click unsubscribe, stop link); `POST /trips/{id}/stop`; SES suppression list on. Domain sender `winterwise.yugraj.in` (DKIM, MAIL FROM, DMARC) set up, waiting for DKIM verification. SES production access requested (case 179750341600364, details sent). Bedrock allowlisting case 179750438300852 open.
- **Send to family** (share sheet / WhatsApp) and **Add to calendar** (.ics with 1 h reminder).
- **Listen** (Amazon Polly, Kajal neural, Hindi and Indian English), `POST /speak`, cached per text.
- **Along the way**: each town with time you reach it, temperature, humidity, wind, fog level and PM2.5 smog (Open-Meteo air quality); follows the slider.
- **Satellite layer**: NOAA-20 VIIRS true colour from NASA GIBS (Terra and Suomi-NPP layers return 404 in Dec 2026).
- All of the above deployed and checked on the live site.
- 88 backend tests pass; backend and frontend type-check; frontend builds.

## Next
1. Bedrock: blocked until AWS finishes verifying the new account (under 2 h); then pick the model and redeploy with `BedrockModelId`.
- SES email live (sandbox; sender verified, Dec 17 15:50). Real re-check email sent through SES.
2. UI polish (teammate), mobile layout check, loading state.
3. Record the demo once deployed (script drafted outside the repo).

## Waiting on
- Team AWS account (teammate is creating it). Until then everything runs locally.

## Known issues
- The "★ best" marker on the chart sits close to the chart title on tall bars.
- Web bundle is 1.3 MB (MapLibre); fine for the demo, could be split later.
- OSRM public server is for light use only; Amazon Location is planned for the deployed version.
