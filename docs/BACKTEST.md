# Accuracy check: last winter (Dec 2025 – Jan 2026)

**Question:** if a family had used WinterWise the day before each trip last winter, how often would it have warned them about the fog they actually met?

## Method
- **What really happened:** hourly visibility reported by 5 north-Indian airports (METAR archive, Iowa Environmental Mesonet). Fog = visibility under 1,000 m.
- **What WinterWise would have known:** the weather model run from **one day earlier** (Open-Meteo "previous runs" archive), so this is a fair night-before test, plus whether the same airport had fog the previous morning (the fog-spell hint the app reads live from airport reports).
- **Hours scored:** 00:00–10:59 India time, Dec 1, 2025 – Jan 31, 2026 (when radiation fog forms). 2,886 hours, 1,228 of them foggy.
- **Reproduce:** `npx tsx scripts/backtest.ts` (downloads once, then uses a local cache).

## Results

| All airports | Caught | Clear hours wrongly warned | Wrong warnings | Skill (caught minus wrongly warned) |
|---|---|---|---|---|
| Forecast ingredients only | 90% | 52% | 44% | 0.38 |
| + fog-spell hint (WinterWise) | 93% | 50% | 42% | 0.43 |
| WinterWise, "high" only | 85% | 31% | 33% | 0.54 |
| Model visibility under 1 km | 0% | 0% | – | 0.00 |
| Warn every night | 100% | 100% | 57% | 0.00 |

Per airport (WinterWise with the fog-spell hint):

| Airport | Hours scored | Fog hours seen | Caught (medium or high) | Caught as high | Caught by model visibility | Clear hours correctly "low" | Wrong warnings (medium or high) | Wrong warnings if you warned every hour |
|---|---|---|---|---|---|---|---|---|
| Delhi (VIDP) | 681 | 306 | 91% | 82% | 0% | 46% | 42% | 55% |
| Lucknow (VILK) | 664 | 267 | 94% | 88% | 0% | 37% | 50% | 60% |
| Amritsar (VIAR) | 682 | 467 | 96% | 90% | 0% | 31% | 25% | 32% |
| Jaipur (VIJP) | 681 | 101 | 87% | 73% | 0% | 66% | 69% | 85% |
| Pantnagar (VIPT) | 178 | 87 | 85% | 69% | 0% | 68% | 28% | 51% |
| **All airports** | 2886 | 1228 | 93% | 85% | 0% | 50% | 42% | 57% |

## What this means
- **The weather model's own "visibility" never once forecast fog under 1 km at these airports, in 1,228 foggy hours.** Apps that show model visibility would have said "clear" every time. That's why WinterWise builds its own fog score.
- WinterWise's **"high"** level caught **85%** of fog hours, and one in three of its high warnings did not turn into fog at the airport.
- The **"medium"** level catches a little more fog but warns on about half of the clear night hours, so the app treats it as "be ready", and its planner weighs high risk three times more than medium.
- January was harder than December: more humid nights stayed clear (likely cloud cover from winter western disturbances, which this version does not use yet).

## Choices made from this data
- The fog-spell hint (±15 points) was chosen after looking at this data; it was the strongest single signal (fog 64% of the time after a foggy morning at the same airport, 14% after a clear one).
- The base score's weights were set by hand from fog physics before this check and were not tuned on it.

## Limits
- Airports are points; a highway 40 km away can be clearer or foggier.
- Only 5 airports with archived data were available, and one season.
- Visibility under 1 km is the standard fog line; drivers have trouble earlier, so real risk starts sooner.
