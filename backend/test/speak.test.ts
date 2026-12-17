import { describe, expect, it } from 'vitest';
import { MAX_SPEAK_CHARS, parseSpeakRequest } from '../src/adapters/polly';
import { speakHandler } from '../src/handlers/api';

const ev = (body: unknown) => ({ body: JSON.stringify(body), requestContext: { http: { method: 'POST' } } }) as never;

describe('speak', () => {
  it('accepts short Hindi or English text', () => {
    expect(parseSpeakRequest({ text: ' सुबह 9:30 पर निकलें ', lang: 'hi' })).toEqual({ text: 'सुबह 9:30 पर निकलें', lang: 'hi' });
  });
  it('rejects other languages, empty and long text', () => {
    expect(() => parseSpeakRequest({ text: 'x', lang: 'fr' })).toThrow(/lang/);
    expect(() => parseSpeakRequest({ text: '  ', lang: 'en' })).toThrow(/Nothing/);
    expect(() => parseSpeakRequest({ text: 'a'.repeat(MAX_SPEAK_CHARS + 1), lang: 'en' })).toThrow(/too long/);
  });
  it('handler returns audio from the speaker, 400 on bad input', async () => {
    const ok = await speakHandler(ev({ text: 'hello', lang: 'en' }), async () => 'QUJD');
    expect(ok.statusCode).toBe(200);
    expect(JSON.parse(ok.body as string)).toEqual({ audio: 'QUJD', format: 'mp3' });
    const bad = await speakHandler(ev({ text: 'hello', lang: 'xx' }), async () => 'QUJD');
    expect(bad.statusCode).toBe(400);
  });
});
