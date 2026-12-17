/** Reads an answer aloud with Amazon Polly (Kajal, neural, speaks Hindi and Indian English). */
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import { createHash } from 'node:crypto';
import { TtlCache } from './cache';
import { BadRequest } from '../service/planTrip';

export const MAX_SPEAK_CHARS = 700;

export interface SpeakRequest {
  text: string;
  lang: 'hi' | 'en';
}

/** Validate a speak request: short text, Hindi or English only. */
export function parseSpeakRequest(body: unknown): SpeakRequest {
  const b = body as { text?: unknown; lang?: unknown } | null;
  const text = typeof b?.text === 'string' ? b.text.trim() : '';
  const lang = b?.lang === 'hi' ? 'hi' : b?.lang === 'en' ? 'en' : null;
  if (!lang) throw new BadRequest('lang must be "hi" or "en".');
  if (!text) throw new BadRequest('Nothing to read.');
  if (text.length > MAX_SPEAK_CHARS) throw new BadRequest(`Text is too long (max ${MAX_SPEAK_CHARS} characters).`);
  return { text, lang };
}

export type Speaker = (r: SpeakRequest) => Promise<string>;

/** Returns base64 mp3. Same text is synthesised once per warm container. */
export function pollySpeaker(region?: string): Speaker {
  const client = new PollyClient(region ? { region } : {});
  const cache = new TtlCache<string>(6 * 3600 * 1000, 300);
  return async ({ text, lang }) => {
    const key = createHash('sha256').update(`${lang}|${text}`).digest('hex');
    const hit = cache.get(key);
    if (hit) return hit;
    const r = await client.send(
      new SynthesizeSpeechCommand({
        Engine: 'neural',
        VoiceId: 'Kajal',
        LanguageCode: lang === 'hi' ? 'hi-IN' : 'en-IN',
        OutputFormat: 'mp3',
        Text: text,
      }),
    );
    const bytes = await r.AudioStream!.transformToByteArray();
    const b64 = Buffer.from(bytes).toString('base64');
    cache.set(key, b64);
    return b64;
  };
}
