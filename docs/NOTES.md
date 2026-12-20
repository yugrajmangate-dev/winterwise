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

## 2026-12-17: features from the competitor review
- Competitors show weather along the route and map layers; we added the same with free sources instead of copying MSN (no public API): Open-Meteo forecast + air quality per town, NASA GIBS satellite tiles.
- GIBS: `MODIS_Terra_*` and `VIIRS_SNPP_*` true-colour layers return 404 for Dec 2026; `VIIRS_NOAA20_*` and `VIIRS_NOAA21_*` work. Pass time about 1:30 PM IST, so before 3 PM we show yesterday's image.
- Polly works on the new account even while Bedrock is blocked. Audio is returned as base64 JSON so the dev server and HTTP API need no binary handling.
- PM2.5 bands use Indian NAQI 24-hour breakpoints on hourly values: a rough guide, labelled as such.

## 2026-12-19: teammate's feature list
- **Timeline uses the forecast's own hour grid.** Open-Meteo hours start at :30 UTC (IST midnight); flooring to the UTC hour skipped every lookup.
- **Change tracker is on the device** (localStorage, key = from/to rounded + IST day). No new backend state; saved trips keep their server-side check history.
- **Road reports share the trips table** (`r#` id prefix, TTL) instead of a new table. Reading scans and filters; fine at hackathon scale, a GSI on a time bucket would be the next step. Rate limit is per Lambda instance: a speed bump, not a wall.
- **Alternatives are planned, not just drawn.** Each road goes through the same planner and forecast cache; roads over 1.35× the main distance are dropped.
- **Route progress uses the drawn line** (≈1 km apart), not the 15 km forecast points, otherwise a car between two points looks up to 7.5 km off the route.
- Chrome's window could not be resized below ~600 px, so the 390 px check ran in a same-origin iframe and measured overflow with JS.
- **Outage, Dec 19 ~16:05 IST, about 3 minutes.** Plain `sam build` failed (esbuild not on PATH), the chained `sam deploy` still ran and uploaded unbuilt TypeScript, so every API call returned 500. Fixed by rebuilding with `npm run build:aws` and redeploying. `npm run deploy:aws` now chains test → build → deploy with `&&`.
- **Amazon Location returns alternatives on all three test corridors** (Delhi→Agra 3, Lucknow→Agra 2, Delhi→Chandigarh 3) where OSRM gives one. Near-copies of the main road are dropped (≥ 85% of the road within 2 km of it).
- **Satellite looked broken (Dec 19 evening).** NASA GIBS serves solid black tiles for a day's pass until it is processed (a few hours after the ~1:30 PM pass); the 3 PM switch was too early. The map now fetches one north-India tile (z6/26/45) and uses the newest day whose tile is over 3 KB (black ≈ 1.6 KB, real ≈ 11 KB). Map is bounded to 60–102°E, 4–38°N so the world view (orbit strips and gaps) can't be reached.
- **Satellite, second fix.** A day is published pass by pass, so one tile can be complete while the west is still black. The map now reads the pixels of the 6 zoom-4 tiles over the region (CORS is open) and uses the newest day with under 2% pure-black pixels in every tile (Dec 19 at 4 PM: 100%, 95%, 35% empty; Dec 18: 0%). It starts on yesterday and only moves to today when today is complete.
- **Scroll-wheel trap.** Scrolling the page over an embedded map zoomed it out to the world. Embedded maps now use cooperative gestures (Ctrl/⌘ + scroll, two fingers on phones); the full-screen Fog Map keeps free gestures.
- **SES stays in sandbox (production access denied).** Saving a trip now checks the address: verified → fine; unknown → SES sends its one-time "Email Address Verification Request" and the app tells the user to click it. Mail errors in a re-check are logged and no longer make the Scheduler retry. Sender is now alerts@ the verified domain (DKIM).
- **Location is asked once.** Browsers never allow silent location; the app shows its own one-line ask, and after "Allow" it uses the Permissions API on later visits to fill From with the nearest town without asking again. Position stays on the device except inside a report the user sends.
- **Warning others without accounts or push:** a report can be shared to WhatsApp / the share sheet with a `?near=lat,lon` link that opens the map on the report with a card explaining it; reports within 3 km of a planned route show as a banner; drive mode speaks reports within 15 km ahead (phone voice, works offline) and vibrates. Web push to people who are not on the site was left out: it needs a service worker, a subscription store and, on iPhone, installing the site as an app.
- SES production access: reply posted on case 179750341600364 on Dec 19 with the double opt-in, suppression list, one-click unsubscribe and DKIM details. MAIL FROM re-check triggered (records were correct, status had stuck at TEMPORARY_FAILURE).

## Trip chat (Dec 20)
- `POST /chat` on its own Lambda (`ChatFunction`). The page sends the question plus a plain-text summary of the current plan (`frontend/src/lib/chatContext.ts`); the system prompt keeps answers to the trip, plan numbers only, no "safe" promises, 4 sentences max.
- Model: Gemini `gemini-3.5-flash-lite` (Bedrock still blocked on the account). `gemini-2.5-flash` returns 404 for new keys.
- Key: `GEMINI_API_KEY` in `.env` only, passed by `scripts/deploy-aws.sh` as the NoEcho stack parameter `GeminiApiKey`. Plain `sam deploy` would reset it to empty, so always use `npm run deploy:aws`.
- 20 questions per IP per hour. Without a key the endpoint answers 503 and the panel shows the error.
- Outage, about 3 min on deploy 11: `useEffect(() => el.scrollIntoView())` returned a Promise (new Chrome behaviour), and React tried to call it as the cleanup, so the page went blank. Fixed in deploy 12. Lesson: effects with arrow expression bodies must not return a value; always use a block body.
