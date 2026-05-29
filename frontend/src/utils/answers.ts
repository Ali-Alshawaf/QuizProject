/**
 * Utilities for handling correct answers in both their legacy single-string
 * format ("A") and the new multi-correct JSON-array format ('["A","B"]').
 *
 * Backward compatibility guarantee:
 *   parseCorrectAnswers("True")      → ["True"]
 *   parseCorrectAnswers('["A","B"]') → ["A", "B"]
 */

export function parseCorrectAnswers(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // fall through to single-value
    }
  }
  return [raw];
}

export function serializeCorrectAnswers(answers: string[]): string {
  if (answers.length === 0) return '';
  if (answers.length === 1) return answers[0];
  return JSON.stringify(answers);
}

/** True if `selected` is among the stored correct answers (case-insensitive). */
export function isAnswerCorrect(
  selected: string | null | undefined,
  storedCorrect: string | null | undefined,
): boolean {
  if (!selected || !storedCorrect) return false;
  const corrects = parseCorrectAnswers(storedCorrect);
  return corrects.some(c => c.toLowerCase() === selected.toLowerCase());
}

/**
 * Normalizes an image URL to always use /api/uploads/ so it travels through
 * the /api Vite-proxy rule in dev (proven reliable through the Replit mTLS
 * proxy chain) and through the /api/uploads static-file middleware in prod.
 * Legacy /uploads/ paths are rewritten; blob: and http URLs are left as-is.
 */
export function normalizeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('blob:') || url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/uploads/')) return '/api' + url;
  return url;
}

/** True if `opt` is a correct answer (for highlighting in review/runner). */
export function isOptionCorrect(
  opt: string,
  storedCorrect: string | null | undefined,
): boolean {
  if (!storedCorrect) return false;
  return parseCorrectAnswers(storedCorrect).some(
    c => c.toLowerCase() === opt.toLowerCase(),
  );
}
