/**
 * Amazon Bedrock rewrite of the answer: warmer, shorter, natural Hindi.
 * It only ever sees the facts we computed and the template answer, and its
 * output is checked: unknown numbers or safety promises -> template is used.
 * Switched on by setting BEDROCK_MODEL_ID (e.g. an inference profile id).
 */
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import type { Answer } from '../core/explain';
import { onlyKnownNumbers, promisesSafety } from '../core/guard';
import type { AnswerFacts } from '../service/planTrip';

const SYSTEM = `You help Indian families decide when to start a highway drive in winter fog.
Rewrite the given answer for a worried parent reading on a phone: 2 or 3 short sentences, plain words, warm but calm.
Rules:
- Use ONLY the times, distances and place names in the facts and the draft. Never add numbers.
- Never say a road or time is "safe". Say "less fog" or "lower risk".
- Keep the confidence level and say they should check again before leaving.
- Hindi must be natural spoken Hindi (Devanagari), not a word-by-word translation.
Reply with JSON only: {"en": "...", "hi": "..."}`;

export function bedrockExplainer(modelId: string, region = process.env.AWS_REGION ?? 'ap-south-1') {
  const client = new BedrockRuntimeClient({ region });
  return async (facts: AnswerFacts, draft: Answer): Promise<Answer & { by: string }> => {
    const prompt = `Facts (JSON):\n${JSON.stringify(facts)}\n\nDraft answer (English):\n${draft.en}\n\nDraft answer (Hindi):\n${draft.hi}`;
    const out = await client.send(
      new ConverseCommand({
        modelId,
        system: [{ text: SYSTEM }],
        messages: [{ role: 'user', content: [{ text: prompt }] }],
        inferenceConfig: { maxTokens: 600, temperature: 0.3 },
      }),
      { abortSignal: AbortSignal.timeout(12000) },
    );
    const text = out.output?.message?.content?.map((c) => c.text ?? '').join('') ?? '';
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    const parsed = JSON.parse(json) as Partial<Answer>;
    if (typeof parsed.en !== 'string' || typeof parsed.hi !== 'string') throw new Error('bad shape');
    const sources = [draft.en, draft.hi, JSON.stringify(facts)];
    for (const t of [parsed.en, parsed.hi]) {
      if (!onlyKnownNumbers(t, sources)) throw new Error('model added numbers');
      if (promisesSafety(t)) throw new Error('model promised safety');
    }
    return { en: parsed.en.trim(), hi: parsed.hi.trim(), by: `bedrock:${modelId}` };
  };
}
