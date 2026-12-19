import { describe, expect, it } from 'vitest';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { reportsHandler } from '../src/handlers/api';
import { cleanNote, memoryReportStore, parseBox, parseReport, RateLimiter } from '../src/service/reports';

const NOW = 1_797_650_000;

const ev = (method: string, body?: unknown, q?: Record<string, string>, ip = '1.2.3.4') =>
  ({
    rawPath: '/reports',
    body: body === undefined ? undefined : JSON.stringify(body),
    queryStringParameters: q,
    requestContext: { http: { method, sourceIp: ip } },
  }) as unknown as APIGatewayProxyEventV2;

describe('reports', () => {
  it('validates a report and sets a 6 hour expiry', () => {
    const r = parseReport({ lat: 27.49123456, lon: 77.67, kind: 'fog', note: ' thick  fog\nnear toll ' }, NOW, 'a');
    expect(r).toMatchObject({ lat: 27.4912, lon: 77.67, kind: 'fog', note: 'thick fog near toll', expiresAtS: NOW + 6 * 3600 });
    expect(() => parseReport({ lat: 51.5, lon: -0.1, kind: 'fog' }, NOW, 'b')).toThrow(/India/);
    expect(() => parseReport({ lat: 27, lon: 77, kind: 'party' }, NOW, 'c')).toThrow(/kind/);
    expect(() => parseReport({ lat: 27, lon: 77, kind: 'fog', note: 'x'.repeat(81) }, NOW, 'd')).toThrow(/80/);
  });

  it('strips markup from notes', () => {
    expect(cleanNote('<script>alert(1)</script>')).toBe('script alert(1) /script');
  });

  it('checks the search box', () => {
    expect(parseBox({ minLat: '27', minLon: '77', maxLat: '29', maxLon: '78' })).toEqual({ minLat: 27, minLon: 77, maxLat: 29, maxLon: 78 });
    expect(() => parseBox({ minLat: '0', minLon: '60', maxLat: '30', maxLon: '90' })).toThrow(/too big/);
    expect(() => parseBox({ minLat: '27' })).toThrow();
  });

  it('limits reports per address', () => {
    const l = new RateLimiter(2, 3600);
    expect(l.allow('ip', NOW)).toBe(true);
    expect(l.allow('ip', NOW + 1)).toBe(true);
    expect(l.allow('ip', NOW + 2)).toBe(false);
    expect(l.allow('other', NOW + 2)).toBe(true);
    expect(l.allow('ip', NOW + 3700)).toBe(true);
  });

  it('stores and lists reports through the handler, hiding old ones', async () => {
    let id = 0;
    let now = NOW;
    const deps = { store: memoryReportStore(), limiter: new RateLimiter(5, 3600), now: () => now, newId: () => `id${++id}` };
    expect((await reportsHandler(ev('POST', { lat: 27.5, lon: 77.7, kind: 'fog' }), deps)).statusCode).toBe(201);
    expect((await reportsHandler(ev('POST', { lat: 28.9, lon: 77.1, kind: 'accident', note: 'two cars' }), deps)).statusCode).toBe(201);
    const box = { minLat: '27', minLon: '77', maxLat: '28', maxLon: '78' };
    const list = JSON.parse((await reportsHandler(ev('GET', undefined, box), deps)).body as string);
    expect(list.reports.map((r: { id: string }) => r.id)).toEqual(['id1']);
    now += 7 * 3600;
    const later = JSON.parse((await reportsHandler(ev('GET', undefined, box), deps)).body as string);
    expect(later.reports).toEqual([]);
  });

  it('answers 429 after too many reports', async () => {
    const deps = { store: memoryReportStore(), limiter: new RateLimiter(1, 3600), now: () => NOW, newId: () => 'x' };
    await reportsHandler(ev('POST', { lat: 27.5, lon: 77.7, kind: 'fog' }), deps);
    expect((await reportsHandler(ev('POST', { lat: 27.5, lon: 77.7, kind: 'fog' }), deps)).statusCode).toBe(429);
  });
});
