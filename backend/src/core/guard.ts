/**
 * Guard for AI-written answers: every number in the AI text must already be
 * in the facts we computed. If the model invents a time or a distance, we
 * throw the text away and use the template answer instead.
 */

/** Numbers as they appear in text: "9:30" -> "9:30", "142 km" -> "142", "0.5" -> "0.5". Hindi digits are folded to ASCII. */
export function numbersIn(text: string): string[] {
  const ascii = text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  return ascii.match(/\d+(?::\d{2}|\.\d+)?/g) ?? [];
}

/** True if every number in `candidate` occurs among the numbers of `allowedSources`. */
export function onlyKnownNumbers(candidate: string, allowedSources: string[]): boolean {
  const allowed = new Set(allowedSources.flatMap(numbersIn));
  // Also allow the hour part of any allowed clock time ("9" from "9:30") and small counting words like "1".
  for (const n of [...allowed]) if (n.includes(':')) allowed.add(n.split(':')[0]!);
  return numbersIn(candidate).every((n) => allowed.has(n) || n === '1' || n === '2');
}

/** Reject answers that promise safety; fog advice must never say a road is safe. */
export function promisesSafety(text: string): boolean {
  return /\b(safe|guaranteed?|no risk|risk-free)\b/i.test(text) || /सुरक्षित है|कोई खतरा नहीं/.test(text);
}
