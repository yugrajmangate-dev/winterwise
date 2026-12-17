import { describe, expect, it } from 'vitest';
import { fogRisk, levelFor } from '../src/core/fogRisk';

// Real cases from the night of Dec 15–16, 2026: Open-Meteo hourly values at
// each airport, compared with what the airport itself reported (METAR).
describe('fogRisk on real Dec 16, 2026 cases', () => {
  it('Lucknow 05:00 IST -> high (airport saw 200 m fog at 08:00)', () => {
    const r = fogRisk({ tempC: 8.0, dewPointC: 6.7, humidity: 92, windKmh: 1.4, localHour: 5 });
    expect(r.level).toBe('high');
  });

  it('Agra 07:00 IST -> high (airport saw 800 m fog at 07:00)', () => {
    const r = fogRisk({ tempC: 8.5, dewPointC: 6.7, humidity: 88, windKmh: 2.7, localHour: 7 });
    expect(r.level).toBe('high');
  });

  it('Delhi 05:00 IST -> low (airport saw 1,500 m mist, no fog)', () => {
    const r = fogRisk({ tempC: 9.6, dewPointC: 5.3, humidity: 75, windKmh: 0.9, localHour: 5 });
    expect(r.level).toBe('low');
  });

  it('Amritsar 02:00 IST -> at least medium (airport saw 500 m fog; model was drier)', () => {
    const r = fogRisk({ tempC: 9.0, dewPointC: 6.1, humidity: 82, windKmh: 1.5, localHour: 2 });
    expect(r.level).not.toBe('low');
  });
});

describe('fogRisk basics', () => {
  it('a dry, windy afternoon is low with no reasons about fog', () => {
    const r = fogRisk({ tempC: 20, dewPointC: 8, humidity: 45, windKmh: 14, localHour: 14 });
    expect(r.level).toBe('low');
    expect(r.score).toBeLessThan(10);
  });

  it('strong wind pulls the score down', () => {
    const calm = fogRisk({ tempC: 8, dewPointC: 7, humidity: 93, windKmh: 2, localHour: 5 });
    const windy = fogRisk({ tempC: 8, dewPointC: 7, humidity: 93, windKmh: 25, localHour: 5 });
    expect(windy.score).toBeLessThan(calm.score);
    expect(windy.reasons.join(' ')).not.toMatch(/calm/);
  });

  it('model fog code and low model visibility add to the score', () => {
    const base = { tempC: 9, dewPointC: 6.5, humidity: 85, windKmh: 6, localHour: 6 };
    const plain = fogRisk(base);
    const withModel = fogRisk({ ...base, weatherCode: 45, modelVisibilityM: 600 });
    expect(withModel.score).toBe(Math.min(100, plain.score + 30));
  });

  it('score stays within 0..100', () => {
    const r = fogRisk({
      tempC: 5, dewPointC: 5, humidity: 100, windKmh: 0, localHour: 5,
      weatherCode: 48, modelVisibilityM: 100,
    });
    expect(r.score).toBe(100);
    expect(r.level).toBe('high');
  });

  it('dew point above temperature (rounding in data) is treated as zero gap', () => {
    const r = fogRisk({ tempC: 6, dewPointC: 6.4, humidity: 99, windKmh: 2, localHour: 6 });
    expect(r.reasons[0]).toMatch(/0\.0 °C/);
  });

  it('reasons are ordered by weight', () => {
    const r = fogRisk({ tempC: 8, dewPointC: 7.2, humidity: 92, windKmh: 2, localHour: 5 });
    expect(r.reasons[0]).toMatch(/dew point/);
    expect(r.reasons[1]).toMatch(/calm/);
  });

  it('level thresholds', () => {
    expect(levelFor(64)).toBe('medium');
    expect(levelFor(65)).toBe('high');
    expect(levelFor(44)).toBe('low');
    expect(levelFor(45)).toBe('medium');
  });

  it('fog the previous morning nearby adds points, a clear previous morning takes them away', () => {
    const base = { tempC: 9, dewPointC: 7, humidity: 88, windKmh: 4, localHour: 6 };
    const plain = fogRisk(base).score;
    expect(fogRisk({ ...base, fogPreviousMorning: true }).score).toBe(plain + 15);
    expect(fogRisk({ ...base, fogPreviousMorning: false }).score).toBe(plain - 15);
    expect(fogRisk({ ...base, fogPreviousMorning: null }).score).toBe(plain);
    expect(fogRisk({ ...base, fogPreviousMorning: true }).reasons.join(' ')).toMatch(/previous morning/);
  });
});
