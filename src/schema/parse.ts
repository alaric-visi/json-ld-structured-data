/** Finding schema in whatever was pasted, and putting it into one plain form. */

export type Values = Record<string, unknown>;

export const isObject = (value: unknown): value is Values =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const listOf = (value: unknown): unknown[] =>
  (Array.isArray(value) ? value.flat(Infinity) : [value]).filter((v) => v !== undefined && v !== null && v !== '');

/** The JSON-LD blocks in a page's source, or the text itself if it has no scripts. */
export function blocksIn(text: string): string[] {
  const scripts = [...text.matchAll(/<script\b([^>]*)>([\s\S]*?)(?:<\/script\s*>|$)/gi)];
  if (scripts.length === 0) return text.trim() ? [text] : [];
  return scripts.filter(([, attributes]) => /ld(\+|&#x2b;|&#43;)json/i.test(attributes)).map(([, , body]) => body);
}

/** Parse one block, forgiving the mistakes that search engines forgive. */
export function parseBlock(block: string): unknown {
  const repaired = () =>
    block
      .replace(/^[\s/*]*(?:<!--|<!\[CDATA\[)[\s/*]*/, '')
      .replace(/[\s/*]*(?:-->|\]\]>)[\s/*]*$/, '')
      .replace(/[\u0000-\u001f]/g, ' ')
      // Strings are matched first, so only commas outside them are removed.
      .replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, (match) => (match === ',' ? '' : match));
  for (const text of [() => block, repaired]) {
    try {
      const value: unknown = JSON.parse(text());
      if (typeof value === 'object' && value !== null) return plain(value);
    } catch {
      // Try again with the repairs, then give up.
    }
  }
  return undefined;
}

const entities: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

/** Some plugins escape text for HTML, although nothing in a script is unescaped. */
const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|quot|apos|lt|gt|nbsp));/gi, (whole, decimal, hex, name) => {
    if (name) return entities[name.toLowerCase()];
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

const withoutPrefix = (name: string) => name.replace(/^(?:https?:\/\/schema\.org\/|schema:)/i, '');

/** Drop the different ways JSON-LD has of writing the same thing. */
function plain(value: unknown): unknown {
  if (typeof value === 'string') return decode(value);
  if (Array.isArray(value)) return value.map(plain);
  if (!isObject(value)) return value;
  for (const wrapper of ['@value', '@list', '@set']) if (wrapper in value) return plain(value[wrapper]);
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      withoutPrefix(key),
      key === '@type' ? listOf(inner).map((type) => withoutPrefix(String(type))) : plain(inner),
    ]),
  );
}

export const typesOf = (node: Values) => listOf(node['@type']).map(String);

/** Everything described at the top level, looking inside @graph. */
export function topLevel(value: unknown): Values[] {
  if (Array.isArray(value)) return value.flatMap(topLevel);
  if (!isObject(value)) return [];
  const { '@graph': graph, ...own } = value;
  return [...topLevel(graph), ...(typesOf(own).length > 0 ? [own] : [])];
}

export function visitObjects(value: unknown, visit: (node: Values) => void) {
  if (Array.isArray(value)) value.forEach((v) => visitObjects(v, visit));
  else if (isObject(value)) {
    visit(value);
    Object.values(value).forEach((v) => visitObjects(v, visit));
  }
}
