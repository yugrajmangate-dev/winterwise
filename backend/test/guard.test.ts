import { describe, expect, it } from 'vitest';
import { numbersIn, onlyKnownNumbers, promisesSafety } from '../src/core/guard';
import { templateAnswer } from '../src/core/explain';

describe('numbersIn', () => {
  it('reads clock times, km and decimals, and Hindi digits', () => {
    expect(numbersIn('Leave at 9:30 AM, about 142 km, 0.5 h')).toEqual(['9:30', '142', '0.5']);
    expect(numbersIn('सुबह ९:३० बजे')).toEqual(['9:30']);
  });
});

describe('onlyKnownNumbers', () => {
  const draft = 'Leave at 9:30 AM instead of 5:00 AM. About 202 km in fog risk (142 km high).';
  it('accepts a rewrite that reuses the same numbers', () => {
    expect(onlyKnownNumbers('Better to start at 9:30 rather than 5:00; you would avoid 142 km of thick fog.', [draft])).toBe(true);
  });
  it('accepts the bare hour of a known time', () => {
    expect(onlyKnownNumbers('Start after 9 in the morning.', [draft])).toBe(true);
  });
  it('rejects an invented time or distance', () => {
    expect(onlyKnownNumbers('Start at 10:15 instead.', [draft])).toBe(false);
    expect(onlyKnownNumbers('Fog covers 60 km.', [draft])).toBe(false);
  });
});

describe('promisesSafety', () => {
  it('flags safety promises in English and Hindi', () => {
    expect(promisesSafety('The road will be safe at 9:30.')).toBe(true);
    expect(promisesSafety('सड़क सुरक्षित है')).toBe(true);
    expect(promisesSafety('Lower fog risk at 9:30.')).toBe(false);
  });
});

describe('template answers pass their own guard', () => {
  it('has no safety promise words', () => {
    // A minimal plan-shaped object is enough for the template.
    const seg = { fromKm: 0, toKm: 10, level: 'high' as const, score: 80, reasons: [], timeS: 1797550200 };
    const opt = (startS: number, highKm: number) => ({ startS, arriveS: startS + 3600, highKm, mediumKm: 0, lowKm: 10 - highKm, cost: highKm, levels: highKm ? 'H' : 'L' });
    const a = templateAnswer(
      {
        planned: opt(1797550200, 10),
        best: opt(1797566400, 0),
        options: [],
        plannedSegments: [seg],
        bestSegments: [{ ...seg, level: 'low' }],
        confidence: 'medium',
        confidenceReason: 'test',
      },
      [
        { lat: 27.5, lon: 77.67, km: 0, offsetS: 0 },
        { lat: 27.4, lon: 77.7, km: 10, offsetS: 600 },
      ],
    );
    expect(promisesSafety(a.en)).toBe(false);
    expect(promisesSafety(a.hi)).toBe(false);
  });
});
