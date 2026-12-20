import { describe, expect, it } from 'vitest';
import { chatHandler } from '../src/handlers/api';
import { answerChat, parseChatRequest, systemPrompt, type ChatModel } from '../src/service/chat';
import { RateLimiter } from '../src/service/reports';

const ev = (body: unknown, ip = '1.2.3.4') =>
  ({ body: JSON.stringify(body), requestContext: { http: { method: 'POST', sourceIp: ip } } }) as never;

describe('trip chat', () => {
  it('rejects empty and long questions', () => {
    expect(() => parseChatRequest({ question: '  ' })).toThrow();
    expect(() => parseChatRequest({ question: 'x'.repeat(301) })).toThrow();
  });

  it('keeps only valid recent history and puts the plan in the prompt', () => {
    const r = parseChatRequest({
      question: 'When should I leave?', lang: 'hi', context: 'Best start 11:00',
      history: [{ role: 'x', text: 'a' }, ...Array.from({ length: 8 }, (_, i) => ({ role: i % 2 ? 'model' : 'user', text: `t${i}` }))],
    });
    expect(r.history).toHaveLength(6);
    expect(r.lang).toBe('hi');
    const p = systemPrompt(r);
    expect(p).toContain('Best start 11:00');
    expect(p).toContain('Hindi');
  });

  it('starts the conversation with the user', async () => {
    let seen: string[] = [];
    const model: ChatModel = { reply: async (_s, turns) => { seen = turns.map((t) => t.role); return ' ok '; } };
    const r = parseChatRequest({ question: 'q', history: [{ role: 'model', text: 'hi' }, { role: 'user', text: 'a' }, { role: 'model', text: 'b' }] });
    expect(await answerChat(r, model)).toBe('ok');
    expect(seen[0]).toBe('user');
    expect(seen.at(-1)).toBe('user');
  });

  it('answers, rate-limits, and says when it is not set up', async () => {
    const deps = { model: { reply: async () => 'Leave at 11.' }, limiter: new RateLimiter(1, 3600), now: () => 1000 };
    const ok = await chatHandler(ev({ question: 'When?' }), deps);
    expect(ok.statusCode).toBe(200);
    expect(JSON.parse(ok.body as string).reply).toBe('Leave at 11.');
    expect((await chatHandler(ev({ question: 'Again?' }), deps)).statusCode).toBe(429);
    expect((await chatHandler(ev({ question: 'x' }), { ...deps, model: undefined })).statusCode).toBe(503);
  });
});
