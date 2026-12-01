/**
 * Index-friendly search.
 *
 * Instead of an unanchored, case-insensitive regex (which forces a full
 * collection scan), every document stores a lowercase `searchTokens` array
 * built from its searchable fields. A multikey index on that array lets us
 * answer *prefix* queries ("rah" → "Rahman") with tight index bounds:
 *
 *   { searchTokens: { $all: [/^rah/, /^square/] } }
 *
 * Every word the user types must prefix-match at least one token, so
 * "rahim square" finds Dr. Rahim at Square Hospital.
 */

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const splitWords = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^\p{L}\p{N}@.+]+/u)
    .map((w) => w.replace(/^[.@+]+|[.@+]+$/g, ''))
    .filter(Boolean);

export function buildSearchTokens(input: {
  text?: (string | undefined | null)[];
  emails?: (string | undefined | null)[];
  phones?: (string | undefined | null)[];
}): string[] {
  const tokens = new Set<string>();

  for (const t of input.text ?? []) {
    if (t) splitWords(t).forEach((w) => tokens.add(w));
  }

  for (const e of input.emails ?? []) {
    if (!e) continue;
    const email = e.toLowerCase().trim();
    tokens.add(email);
    const [local] = email.split('@');
    if (local) splitWords(local.replace(/[._-]/g, ' ')).forEach((w) => tokens.add(w));
  }

  for (const p of input.phones ?? []) {
    if (!p) continue;
    const digits = p.replace(/\D/g, '');
    if (!digits) continue;
    tokens.add(digits);
    // Bangladeshi numbers are often typed without the country code
    if (digits.startsWith('880')) tokens.add(digits.slice(2));
  }

  return [...tokens];
}

export function buildSearchFilter(search?: string): Record<string, unknown> | undefined {
  if (!search) return undefined;
  const words = splitWords(search)
    .map((w) => (/^\+?[\d\s-]+$/.test(w) ? w.replace(/\D/g, '') : w))
    .filter(Boolean)
    .slice(0, 5);
  if (!words.length) return undefined;
  return { searchTokens: { $all: words.map((w) => new RegExp(`^${escapeRegex(w)}`)) } };
}
