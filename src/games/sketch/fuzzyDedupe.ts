const STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'by', 'is', 'are', 'was',
  'were', 'be', 'and', 'or', 'with', 'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'this', 'that', 'it'
]);

function singularizeToken(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(ches|shes|xes|zes|sses)$/.test(word) && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/**
 * Normalizes a caption/prompt for fuzzy duplicate detection:
 * lowercases, strips punctuation, drops common articles/prepositions,
 * and applies light singularization.
 */
export function normalizeCaption(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const tokens = cleaned
    .split(' ')
    .filter(Boolean)
    .filter((t) => !STOPWORDS.has(t))
    .map(singularizeToken);

  return tokens.length > 0 ? tokens.join(' ') : cleaned;
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function levenshteinSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDistance(a, b) / maxLen;
}

export function tokenJaccardSimilarity(a: string, b: string): number {
  const setA = new Set(a.split(' ').filter(Boolean));
  const setB = new Set(b.split(' ').filter(Boolean));
  if (setA.size === 0 && setB.size === 0) return 1;
  let overlap = 0;
  for (const tok of setA) {
    if (setB.has(tok)) overlap++;
  }
  const union = setA.size + setB.size - overlap;
  return union === 0 ? 0 : overlap / union;
}

/**
 * Returns true if two captions are effectively duplicates
 * (articles/plurals/punctuation differences, minor typos, or reordered words).
 */
export function areCaptionsTooSimilar(a: string, b: string): boolean {
  const rawA = a.trim().toLowerCase();
  const rawB = b.trim().toLowerCase();
  if (!rawA || !rawB) return false;
  if (rawA === rawB) return true;

  const normA = normalizeCaption(rawA);
  const normB = normalizeCaption(rawB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  // Catch typos and minor spelling variations
  if (levenshteinSimilarity(normA, normB) >= 0.84) {
    return true;
  }

  // Catch reordered phrases sharing almost all content words
  const tokensA = normA.split(' ').filter(Boolean);
  const tokensB = normB.split(' ').filter(Boolean);
  if (tokensA.length >= 2 && tokensB.length >= 2) {
    if (tokenJaccardSimilarity(normA, normB) >= 0.75) {
      return true;
    }
  }

  return false;
}
