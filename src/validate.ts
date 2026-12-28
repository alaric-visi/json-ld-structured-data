/** Formats that a single text answer can be held to. */
export type Format =
  | 'url' | 'email' | 'tel' | 'date' | 'number' | 'integer' | 'language' | 'currency'
  | 'searchUrl' | 'lei' | 'duns' | 'gln' | 'iso6523';

const hasScheme = /^[a-z][a-z\d+.-]*:/i;
const looksLikeDomain = /^[a-z\d-]+(\.[a-z\d-]+)+([/?#:]|$)/i;

/**
 * Tidy a web address: add https:// to a bare domain, and resolve a path such as
 * /logo.png against the homepage. Anything unrecognised is returned untouched so
 * the user sees what they typed, and validation flags it.
 */
export function tidyUrl(input: string, base?: string): string {
  const value = input.trim();
  if (!value) return '';
  if (value.startsWith('/') && base) {
    try {
      return new URL(value, base).href;
    } catch {
      return value;
    }
  }
  if (looksLikeDomain.test(value)) return `https://${value}`;
  return value;
}

export function isWebUrl(value: string): boolean {
  if (!hasScheme.test(value) || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.');
  } catch {
    return false;
  }
}

/** Canonical homepage address, or undefined until a usable one has been typed. */
export function homepageUrl(input: string): string | undefined {
  const tidy = tidyUrl(input);
  if (!isWebUrl(tidy)) return undefined;
  const url = new URL(tidy);
  return url.origin + url.pathname;
}

/** Parse a plain decimal. Undefined for blank or malformed input. */
export function toNumber(input: string): number | undefined {
  const value = input.trim();
  return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : undefined;
}

export function isIsoDate(value: string): boolean {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
  if (!match) return false;
  const month = Number(match[2] ?? 1);
  const day = Number(match[3] ?? 1);
  const date = new Date(Date.UTC(Number(match[1]), month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const patterns: Partial<Record<Format, [RegExp, string]>> = {
  email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Use a full email address, such as hello@example.com.'],
  tel: [/^\+\d[\d\s().-]{5,}$/, 'Start with + and the country code, such as +44 20 7946 0000.'],
  language: [/^[a-z]{2,3}(-[a-z\d]{2,8})*$/i, 'Use a language code, such as en-GB or fr.'],
  currency: [/^[A-Z]{3}$/, 'Use a three-letter code in capitals, such as GBP.'],
  lei: [/^[A-Z\d]{18}\d{2}$/, 'An LEI is 20 letters and digits, ending in two digits.'],
  duns: [/^\d{2}-?\d{3}-?\d{4}$/, 'A D-U-N-S number has nine digits.'],
  gln: [/^\d{13}$/, 'A GLN has 13 digits.'],
  iso6523: [/^\d{4}:\S+$/, 'Use a four-digit code, a colon, then the number, such as 0060:150483782.'],
};

/** Explain what is wrong with an answer, or return undefined if it is fine. */
export function formatProblem(format: Format, input: string): string | undefined {
  const value = input.trim();
  if (!value) return undefined;
  switch (format) {
    case 'url':
      return isWebUrl(tidyUrl(value, 'https://example.com'))
        ? undefined
        : 'Use a full web address, such as https://www.example.com/about.';
    case 'searchUrl':
      return value.includes('{search_term_string}') &&
        isWebUrl(tidyUrl(value, 'https://example.com').replace('{search_term_string}', 'x'))
        ? undefined
        : 'Use your search results address with {search_term_string} where the search words go.';
    case 'date':
      return isIsoDate(value) ? undefined : 'Use a year, or a date written as 2015-03-28.';
    case 'number':
      return toNumber(value) === undefined ? 'Use digits only, such as 4.99.' : undefined;
    case 'integer':
      return /^\d+$/.test(value) ? undefined : 'Use a whole number with no commas.';
    default: {
      const [pattern, message] = patterns[format]!;
      return pattern.test(value) ? undefined : message;
    }
  }
}
