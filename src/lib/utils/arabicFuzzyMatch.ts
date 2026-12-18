import type { PersonCandidate } from "@/lib/types/database";

const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;

export function normalizeArabic(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, "")
    .replace(TATWEEL, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ");
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

export function similarityScore(rawQuery: string, rawTarget: string): number {
  const q = normalizeArabic(rawQuery);
  const t = normalizeArabic(rawTarget);
  if (!q || !t) return 0;
  if (q === t) return 1;
  if (t.includes(q) || q.includes(t)) {
    const ratio = Math.min(q.length, t.length) / Math.max(q.length, t.length);
    return Math.max(0.75, 0.72 + ratio * 0.25);
  }

  // Word-level best match (handles first-name queries like "محمد" matching "محمد سيد")
  const qTokens = q.split(" ").filter(Boolean);
  const tTokens = t.split(" ").filter(Boolean);
  let tokenMatches = 0;
  for (const qt of qTokens) {
    let bestToken = 0;
    for (const tt of tTokens) {
      if (qt === tt) {
        bestToken = 1;
        break;
      }
      const dist = levenshtein(qt, tt);
      const maxLen = Math.max(qt.length, tt.length);
      bestToken = Math.max(bestToken, 1 - dist / maxLen);
    }
    tokenMatches += bestToken;
  }
  const tokenScore = qTokens.length > 0 ? tokenMatches / qTokens.length : 0;

  const fullDist = levenshtein(q, t);
  const fullScore = 1 - fullDist / Math.max(q.length, t.length);

  return Math.max(fullScore, tokenScore * 0.92);
}

export interface FuzzyMatchResult {
  best: PersonCandidate | null;
  ambiguous: PersonCandidate[];
  candidates: PersonCandidate[];
}

export function arabicFuzzyMatch(
  query: string | null | undefined,
  items: Array<{
    id: string;
    name: string;
    avatar_url: string | null;
    kind: "contact" | "supplier";
  }>,
  threshold = 0.55
): FuzzyMatchResult {
  if (!query || !query.trim() || items.length === 0) {
    return { best: null, ambiguous: [], candidates: [] };
  }

  const scored = items
    .map((item) => ({
      ...item,
      score: similarityScore(query, item.name),
    }))
    .filter((c) => c.score >= threshold)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return { best: null, ambiguous: [], candidates: [] };
  }

  const top = scored[0];
  // Consider ambiguous if another candidate is close to the top score
  // or multiple people share the exact first name spoken
  const closeCandidates = scored.filter(
    (c, idx) => idx === 0 || top.score - c.score <= 0.14
  );

  if (closeCandidates.length >= 2 && top.score < 0.98) {
    return {
      best: null,
      ambiguous: closeCandidates.slice(0, 3),
      candidates: scored.slice(0, 5),
    };
  }

  return {
    best: top,
    ambiguous: [],
    candidates: scored.slice(0, 5),
  };
}
