# WinterWise: research and build plan

Research and plan written on Dec 16, 2026, before the build started (planning is allowed before the clock). Building started Dec 17, 2026.

## 1. The product in one line

**WinterWise tells a family driving a foggy highway in December the safest time to leave, and warns them the evening before if that changes.**

- Person: a family (or a cab driver) doing an early-morning highway drive in north India in Dec–Jan, e.g. Delhi → Agra on the Yamuna Expressway.
- Moment: the night before, deciding "do we leave at 5 AM as planned?"
- Decision it gives: "Leave at 9:30, not 6:00. Between Mathura and Agra the fog is likely thick from 5 to 8 AM. Medium confidence." Plus why, plus what to do if they must go early.

Everything else from the first WinterWise draft (destination index, closures, trek mode, alternatives) is out of scope.

## 2. Research findings

### 2.1 The problem is real and big [Certain/Likely as tagged]
- MoRTH data, via news reports: fog and mist crashes killed **14,617 people in 2023** (34,266 crashes, about 7% of all crashes); Uttar Pradesh alone had 4,408 of those deaths. A 2024 figure of 15,115 deaths is reported second-hand. [Likely: secondary sources; check the MoRTH PDF before quoting in the video]
- Fog is patchy and local. Real airport reports for the night of Dec 15–16, 2026 [Certain, fetched from aviationweather.gov]:

| Airport | Lowest visibility | Hours under 1,000 m |
|---|---|---|
| Lucknow (VILK) | 200 m, fog | 9.5 |
| Amritsar (VIAR) | 500 m, fog | 16 |
| Agra (VIAG) | 800 m, fog | 1.5 |
| Delhi (VIDP) | 1,500 m, mist | 0 |
| Chandigarh (VICG) | 1,500 m, mist | 0 |

  So on the same night one city is clear and the next is at 200 m. That is exactly why a per-route, per-hour view helps.

### 2.2 Who already does this
| Product | What it does | Gap for our user |
|---|---|---|
| Drive Weather, Weather on the Way, Highway Weather: Wayther, DriveCast (iOS, mostly US/EU) | Weather along a route at the time you pass each point; change departure time | Built for rain and snow; use global model output that misses Indian radiation fog (see 2.3); English only; no "best time" answer, the user has to compare |
| Rajmargyatra (NHAI, official) | Highway services, complaints, "real-time weather" | No route-and-time fog plan found in official material |
| NHAI × Jio MoU | Telecom warnings for fog-prone stretches, pilot phase | Warns when you are already there, not the night before |
| Mappls (MapmyIndia) | Hazard alerts: black spots, speed breakers | No fog forecast found |
| Google Maps | Traffic, closures | No fog forecast |
| IMD bulletins / Mausam app | District fog warnings, text | Not tied to your route or departure time |

[Likely: from app-store listings and news; none of these was used hands-on]

**Our gap:** nobody answers "when should I leave on this route?" for Indian fog, in Hindi or English, the night before, with an honest confidence level.

### 2.3 The data problem, and how we handle it (the key technical insight)
Tested on the night of Dec 16 [Certain]:
- Open-Meteo's default `visibility` for Agra on Dec 16 morning said **5.4 km**, weather code "clear"; the airport reported **800 m fog**. GFS gives a flat 24 km; ECMWF gives no visibility at all; ICON flagged fog once. **Model visibility is not usable for Indian fog.**
- But the ingredients of radiation fog are in the model: a small gap between temperature and dew point, high humidity, near-calm wind, clear sky, late night or early morning. On Dec 16:
  - Lucknow, 05:00: gap 1.3 °C, RH 92%, wind 1.4 km/h → fog seen (200 m at 08:00). Caught.
  - Agra, 07:00: gap 1.8 °C, RH 88%, wind 2.7 km/h → fog seen (800 m at 07:00). Caught.
  - Delhi: gap 4 to 5 °C → no fog seen. Correct.
  - Amritsar: gap about 3 °C → fog seen (500 m). **Missed.**
- So a transparent fog-risk score built from these ingredients works on 3 of 4 cases on one night. That isn't proof, but it's a usable start.

**Method (three layers, all shown to the user):**
1. **Forecast layer:** fog-risk score per route point per hour from the temperature/dew-point gap, humidity, wind, low cloud, hour of day, and the model's own fog/visibility flag as a small extra input. Output Low / Medium / High, with the reasons in words.
2. **Live layer:** the latest airport reports (METAR) within about 50 km of the route override the forecast for "right now" and the next 2 hours.
3. **Proof layer (backtest):** score every night of Dec 2025 – Jan 2026 at 6–8 airports against what the airports actually reported (free archive at Iowa Environmental Mesonet, checked working on Dec 16) and Open-Meteo's historical forecasts. Publish the hit rate and false-alarm rate in the README and show it for about 10 seconds in the video. Judges rarely see a team measure its own accuracy.

Rules: never say "safe"; always show confidence; the AI model only explains numbers we computed, never invents them.

### 2.4 Other data checked on Dec 16
- Route: OSRM public server, Delhi → Agra returned 202 km, 2.5 h [Certain]. Plan to use **Amazon Location Service** routes (more AWS on screen), OSRM as fallback. India road coverage of Amazon Location is not confirmed yet [Guessing]: test it first thing.
- Hospitals and fuel: the OpenStreetMap Overpass servers timed out from here twice [Certain]. Use **Amazon Location Places** (search nearby), and cache results for the demo routes.
- Bedrock in India: Claude Haiku 4.5 is available to India customers through cross-Region inference; Nova Lite appears in the Mumbai tables [Likely]. Confirm in the console after the account exists.
- Live airport reports: aviationweather.gov API, free, no key [Certain].

## 3. Scope

**Must have (the video depends on these):**
1. Trip form: from, to, date, planned start time. Two preset demo routes.
2. Map: the route colored by fog risk for the chosen start time.
3. Departure slider (every 30 min across about 12 hours) and a small chart: "km driven in thick fog" for each start time; the best time is highlighted.
4. Answer card: best time, why, confidence, what to do if you must leave early (fog-driving tips from official road-safety guidance, linked).
5. Hindi / English toggle for the answer (Bedrock writes it from our numbers).
6. Save trip → evening-before re-check → email if the answer changed.

**Nice to have (only if day 3 is ahead):** nearest hospital/fuel on the foggy stretch; Marathi; "live now" airport badges on the map; shareable trip link for WhatsApp.

**Out:** road closures, destination index, trek mode, chat, user accounts, mobile app.

## 4. Architecture

```
Browser (React + Vite + Tailwind + MapLibre)      ← hosted on AWS Amplify Hosting
   │  HTTPS
   ▼
Amazon API Gateway (HTTP API)
   ├─ POST /plan     → Lambda "planner"
   │                    ├─ Amazon Location: route (fallback OSRM)
   │                    ├─ Open-Meteo: hourly forecast per route point (cached)
   │                    ├─ aviationweather.gov: latest airport reports
   │                    ├─ fog-risk score + best-start search (pure function, unit tested)
   │                    └─ Amazon Bedrock: Hindi/English explanation of the result
   ├─ POST /trips    → Lambda "trips" → DynamoDB (Trips) + EventBridge Scheduler (evening before, 2 h before)
   └─ GET  /trips/id → Lambda "trips"
EventBridge Scheduler ──▶ Lambda "recheck" → re-run plan → if changed → Amazon SES email
DynamoDB: Trips table; WeatherCache table (grid cell + hour, TTL 3 h)
Infrastructure as code: AWS SAM. Logs: CloudWatch.
```

- Language: TypeScript for both frontend and Lambdas (one language for the two of us).
- Sampling: a route point every ~15 km; time at each point = start + share of route duration; fog slows nothing in the model (simple, stated).
- Best start = the start time with the fewest km in High risk, then Medium, closest to the planned time.
- Bedrock guard: we pass only computed facts; reject an answer containing a number we didn't pass, and fall back to a fixed template.
- Email: SES in sandbox sends only to verified addresses, which is fine for the demo (our two emails). SMS in India needs DLT registration, so not now.

**Path B (no AWS account):** same Lambdas run locally with SAM CLI + LocalStack (API Gateway, Lambda, DynamoDB, EventBridge, SES emulated); the explanation comes from a Strands Agents call with the Gemini key. It works, but the video shows less AWS. Path A is better for the "built on AWS" score.

### Cost (Path A) [Likely]
| Service | Use | Expected cost |
|---|---|---|
| Lambda, API Gateway, DynamoDB, EventBridge Scheduler, CloudWatch | Demo-size traffic | ₹0 (always-free or cents) |
| Amplify Hosting | One small site | ₹0 to cents |
| Amazon Location (routes, places, map) | A few hundred calls | Free trial for the first 3 months, then from credits |
| Bedrock (Haiku 4.5 or Nova Lite) | ~500 short explanations | About $1–3 from credits |
| SES | A few emails | Cents |

Total well under $10 of the $100–200 starting credits. Set a **$5 budget alert** on day 1.

## 5. 3.5-day plan

| Day | Backend (backend, AWS, data) | Frontend (UI, tests, content) |
|---|---|---|
| **Thu Dec 17** | 8:00 repo, docs, SAM skeleton, deploy "hello" Lambda; test Amazon Location India route; fog-score function + unit tests using the Dec 16 real Lucknow/Agra/Delhi/Amritsar numbers; start backtest script | Node 22, Git, VS Code check; React + Tailwind skeleton; one-screen layout (form, map, slider, answer card); MapLibre map with a route line |
| **Fri Dec 18** | `/plan` end to end on AWS (route, forecast, airports, score, best start); Bedrock explanation with guard; weather cache | Connect UI to `/plan`; colored route; slider + "km in fog" chart; Hindi/English toggle; loading and error states |
| **Sat Dec 19** | `/trips` + EventBridge Scheduler + SES re-check email; backtest numbers in README; hospitals/fuel if time | Mobile layout, polish, empty states; test cases for 3 routes; README screenshots; Hindi text review |
| **Sun Dec 20** | 6–9 AM: record real morning fog live data if available; video edit; writeup; submit by **6 PM** (form opens 8 AM), not midnight | Record screen parts, voice-over in plain English, final test on phone, check the YouTube link signed-out |

Daily: commit small, run tests, update `docs/PROJECT_STATUS.md` and BRIEF.md checklist.

## 6. Video (3:00 max; judges see only this)
1. 0:00–0:15: Problem: the fog crash numbers, a family planning a 5 AM drive Delhi → Agra.
2. 0:15–1:45: Demo: enter trip; the fog band on the map; drag the slider; best time lights up; answer in Hindi; save trip; the evening email arrives on the phone.
3. 1:45–2:15: Honesty: "forecast visibility said 5 km, the airport saw 800 m": how our score caught it, and our backtest hit rate.
4. 2:15–2:45: AWS architecture diagram with each service named, plus a quick AWS console view (Lambda, Scheduler, DynamoDB).
5. 2:45–3:00: Who it helps and what's next (NHAI/Rajmargyatra integration, SMS).

## 7. Risks
| Risk | Plan |
|---|---|
| Fog score is wrong on demo day | Show confidence; backtest numbers; never say "safe" |
| Amazon Location weak on Indian roads | OSRM fallback, decided by 11 AM Thu |
| AWS account not ready / Bedrock access delay | Path B ready; template text instead of Bedrock |
| No fog on video morning | Use a recorded real foggy morning (keep saved API responses from Dec 17–19 nights) |
| Looks like the sample "Fog Mode" idea | Ours is roads + departure time + proof of accuracy; say so in the first 15 seconds |
| Too much scope | The "Must have" list only, until it's all done |

## Sources
- MoRTH figures via: https://indianopinion.org/festive-season-fog-driving-tips-after-14617-deaths-in-2023/ and https://morth.gov.in/backend/documents/uploaded/Road-Accident-in-India-2023-Publications.pdf
- Route-weather apps: https://apps.apple.com/app/1424517685 (Drive Weather), https://apps.apple.com/us/app/weather-on-the-way/id1471394318, https://apps.apple.com/app/id6449394257 (Wayther)
- Rajmargyatra: https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1945405 ; NHAI × Jio: https://www.tribuneindia.com/news/business/jio-users-to-get-advance-security-warnings-on-highways-company-signs-mou-with-nhai
- Bedrock in India: https://aws.amazon.com/blogs/machine-learning/access-anthropic-claude-models-in-india-on-amazon-bedrock-with-global-cross-region-inference
- Amazon Location pricing: https://aws.amazon.com/location/pricing
- Data tested: api.open-meteo.com, aviationweather.gov/api/data/metar, mesonet.agron.iastate.edu (METAR archive), router.project-osrm.org

