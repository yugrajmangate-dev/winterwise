const UA = 'WinterWise/0.1 (hackathon project)';

export class UpstreamError extends Error {
  constructor(
    public source: string,
    message: string,
  ) {
    super(`${source}: ${message}`);
  }
}

export async function getJson<T>(source: string, url: string, timeoutMs = 10000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new UpstreamError(source, e instanceof Error ? e.message : String(e));
  }
  if (!res.ok) throw new UpstreamError(source, `HTTP ${res.status}`);
  const text = await res.text();
  if (!text.trim()) return [] as unknown as T; // aviationweather returns an empty body when nothing matches
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new UpstreamError(source, 'response was not JSON');
  }
}
