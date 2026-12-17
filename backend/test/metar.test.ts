import { describe, expect, it } from 'vitest';
import { foggyMornings, istDay, latestPerStation, parseAirportJson, shortAirportName, visibilityFromRaw, type AirportReport } from '../src/core/metar';

describe('visibilityFromRaw', () => {
  it('reads real Delhi fog report (Dec 17, 2026, 09:00 IST)', () => {
    expect(
      visibilityFromRaw('METAR VIDP 170330Z 00000KT 0600 R28/1800 R27/1800 MIFG FEW100 13/10 Q1019 NOSIG'),
    ).toBe(600);
  });
  it('reads real Amritsar fog report', () => {
    expect(visibilityFromRaw('METAR VIAR 160230Z 00000KT 0500 R34/1300 R16/1000 FG SCT090 09/08 Q1017 NOSIG')).toBe(500);
  });
  it('handles variable wind direction group', () => {
    expect(visibilityFromRaw('METAR VILK 160230Z 27004KT 240V300 0200 FG NSC 08/08 Q1018')).toBe(200);
  });
  it('9999 and CAVOK mean 10 km or more', () => {
    expect(visibilityFromRaw('METAR VICG 161200Z 30005KT 9999 NSC 20/05 Q1015')).toBe(10000);
    expect(visibilityFromRaw('METAR VIAG 161200Z 30005KT CAVOK 20/05 Q1015')).toBe(10000);
  });
  it('returns null when there is no visibility group', () => {
    expect(visibilityFromRaw('METAR VIDP 170330Z 00000KT')).toBeNull();
  });
});

describe('parseAirportJson', () => {
  const rec = {
    icaoId: 'VIDP',
    obsTime: 1797478200,
    visib: 0.37,
    wxString: 'MIFG',
    rawOb: 'METAR VIDP 170330Z 00000KT 0600 R28/1800 MIFG FEW100 13/10 Q1019 NOSIG',
    lat: 28.567,
    lon: 77.117,
    name: 'New Delhi/Gandhi Intl, DL, IN',
  };
  it('parses a real record', () => {
    const r = parseAirportJson(rec)!;
    expect(r.station).toBe('VIDP');
    expect(r.visibilityM).toBe(600);
    expect(r.fog).toBe(true);
  });
  it('fog only in the trend part does not count', () => {
    const r = parseAirportJson({
      ...rec,
      wxString: 'HZ',
      rawOb: 'METAR VIAR 161200Z 03004KT 1700 HZ FEW030 16/10 Q1016 BECMG 1500 FG',
    })!;
    expect(r.fog).toBe(false);
    expect(r.visibilityM).toBe(1700);
  });
  it('falls back to miles when raw has no visibility', () => {
    const r = parseAirportJson({ ...rec, rawOb: 'METAR VIDP 170330Z 00000KT', visib: '6+' })!;
    expect(r.visibilityM).toBe(9656);
  });
  it('rejects records without position', () => {
    expect(parseAirportJson({ ...rec, lat: undefined })).toBeNull();
  });
  it('short names', () => {
    expect(shortAirportName('New Delhi/Gandhi Intl, DL, IN')).toBe('New Delhi');
    expect(shortAirportName('Agra, UP, IN')).toBe('Agra');
  });
});

describe('foggyMornings and latestPerStation', () => {
  // 2026-12-16 02:00 UTC = 07:30 IST; 2026-12-16 12:00 UTC = 17:30 IST
  const mk = (timeS: number, vis: number, fog = false): AirportReport => ({
    station: 'VILK', name: 'Lucknow', lat: 26.76, lon: 80.89, timeS, visibilityM: vis, fog, weather: '', raw: '',
  });
  const morning = Date.UTC(2026, 11, 16, 2, 0) / 1000;
  const evening = Date.UTC(2026, 11, 16, 12, 0) / 1000;
  it('marks a morning foggy when visibility drops under 1 km', () => {
    const [st] = foggyMornings([mk(morning, 200), mk(morning + 1800, 3000), mk(evening, 400)]);
    expect(st!.mornings.get('2026-12-16')).toBe(true);
    expect(st!.mornings.size).toBe(1); // the evening report is ignored
  });
  it('a clear morning is recorded as false', () => {
    const [st] = foggyMornings([mk(morning, 5000)]);
    expect(st!.mornings.get('2026-12-16')).toBe(false);
  });
  it('istDay uses India time', () => {
    expect(istDay(Date.UTC(2026, 11, 16, 19, 0) / 1000)).toBe('2026-12-17'); // 00:30 IST
  });
  it('latestPerStation keeps the newest', () => {
    const r = latestPerStation([mk(morning, 200), mk(evening, 400)]);
    expect(r).toHaveLength(1);
    expect(r[0]!.timeS).toBe(evening);
  });
});
