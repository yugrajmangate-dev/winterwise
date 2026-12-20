/** Google Gemini (generateContent REST API) for the trip chat. The key stays on the server. */
import type { ChatModel, ChatTurn } from '../service/chat';
import { UpstreamError } from './http';

export function geminiModel(apiKey: string, model: string, fetchFn: typeof fetch = fetch): ChatModel {
  return {
    async reply(system: string, turns: ChatTurn[]) {
      const res = await fetchFn(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
            generationConfig: { temperature: 0.3, maxOutputTokens: 600 },
          }),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!res.ok) {
        console.error(JSON.stringify({ msg: 'gemini error', status: res.status, body: (await res.text()).slice(0, 300) }));
        throw new UpstreamError('assistant', `status ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
      };
      return (data.candidates?.[0]?.content?.parts ?? [])
        .filter((p) => !p.thought)
        .map((p) => p.text ?? '')
        .join('');
    },
  };
}
