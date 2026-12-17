# Project status

Last updated: 2026-12-17

## Done
- Repo created (Dec 17, 09:05 IST), plan moved into `docs/PLAN.md`.

## In progress
- Fog-risk score with tests (real Dec 16 airport data).

## Next
1. Route sampling + departure planner (pure functions, tested).
2. Adapters: Open-Meteo, aviationweather.gov, OSRM; `POST /plan` Lambda; SAM template; local dev server.
3. Web app: form, map, start-time slider, "km in fog" chart, answer card.
4. Real AWS deploy when the team account is ready; Bedrock explanation; Amazon Location.
5. Save trip + EventBridge Scheduler re-check + SES email.
6. Backtest against last winter's airport reports.

## Waiting on
- Team AWS account (being created by a teammate). Until then everything runs locally with SAM CLI.

## Known issues
- None yet.
