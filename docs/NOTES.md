# Notes: decisions and lessons

## 2026-12-17
- **Model visibility is not used as the main fog signal.** On Dec 16 Open-Meteo said 5.4 km at Agra while the airport reported 800 m fog; GFS gives a flat 24 km and ECMWF gives none. The fog score uses temperature/dew-point gap, humidity, wind, and hour; model fog codes add a little.
- **All times are handled as UTC epoch seconds** inside the backend; India-local hour for the score uses a fixed +05:30 offset (India has no daylight saving).
- **Local stack without LocalStack.** LocalStack needs its own account since March 2026, so local runs use SAM CLI (`sam local`) and Amazon DynamoDB Local. A tiny Node dev server wraps the same handlers for fast iteration without Docker.
- **Every outside call sits behind an adapter** (weather, airport reports, route, explanation), so Bedrock and Amazon Location can replace the free sources without touching the core logic.
- **One language:** TypeScript for the Lambdas and the web app; tests with Vitest.
- **Accuracy check against last winter** (`scripts/backtest.ts`, results in `docs/BACKTEST.md`): with forecasts from one day earlier, model visibility caught 0% of 1,228 fog hours at 5 airports; the fog score's "high" level caught 85% with one in three high warnings wrong. Medium is noisy (warns on half of clear night hours), so the planner weighs high 3× medium.
- **Fog-spell hint (±15 points):** fog at the nearest airport (within 60 km) the previous morning. Strongest single signal in last winter's data (64% fog after a foggy morning vs 14% after a clear one). The app gets it from the last 36 h of airport reports, so no extra service is needed.
- Forecast archive's cloud-cover values for these points came back empty, so a cloud factor (likely why January had more false alarms) is left for later.

## 2026-12-17: first deploy
- New AWS accounts on the Free plan return `AccessDeniedException: Your account is currently being verified` from Bedrock for up to ~2 hours. Everything else (Lambda, API Gateway, DynamoDB, Scheduler, Location, Amplify) worked straight away.
- Account plan is FREE with credits; budgets already set by the account owner.
- MapLibre v6 computes its worker URL from `import.meta.url`; after Vite bundles it into `assets/index-*.js` that file does not exist, so the map stays blank in production only. Fix: `import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'; setWorkerUrl(workerUrl)`.
- Amplify manual deploy (create-deployment → upload zip → start-deployment) avoids authorising GitHub access for the hackathon.
