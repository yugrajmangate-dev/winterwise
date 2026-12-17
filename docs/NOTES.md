# Notes: decisions and lessons

## 2026-12-17
- **Model visibility is not used as the main fog signal.** On Dec 16 Open-Meteo said 5.4 km at Agra while the airport reported 800 m fog; GFS gives a flat 24 km and ECMWF gives none. The fog score uses temperature/dew-point gap, humidity, wind, and hour; model fog codes add a little.
- **All times are handled as UTC epoch seconds** inside the backend; India-local hour for the score uses a fixed +05:30 offset (India has no daylight saving).
- **Local stack without LocalStack.** LocalStack needs its own account since March 2026, so local runs use SAM CLI (`sam local`) and Amazon DynamoDB Local. A tiny Node dev server wraps the same handlers for fast iteration without Docker.
- **Every outside call sits behind an adapter** (weather, airport reports, route, explanation), so Bedrock and Amazon Location can replace the free sources without touching the core logic.
- **One language:** TypeScript for the Lambdas and the web app; tests with Vitest.
