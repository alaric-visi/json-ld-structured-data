import { readFileSync } from 'node:fs';

/**
 * The schema.org vocabulary, read out of schema-dts's generated types, so tests
 * can ask whether a property really belongs to a type.
 */
const source = readFileSync(
  new URL('../node_modules/schema-dts/dist/schema.d.ts', import.meta.url),
  'utf8',
);

type Entry = { parents: string[]; properties: Set<string> };
const entries = new Map<string, Entry>();

for (const [, name, parents, body] of source.matchAll(
  /^interface (\w+?)Base(?: extends ([^{]+))? \{\n([\s\S]*?)^\}/gm,
)) {
  entries.set(name, {
    parents: (parents ?? '').split(',').map((p) => p.trim().replace(/Base$/, '')).filter(Boolean),
    properties: new Set([...body.matchAll(/^ {4}"([^"]+)"\?:/gm)].map((m) => m[1])),
  });
}

/** Types with no properties of their own only declare which type they borrow from. */
const aliases = new Map(
  [...source.matchAll(/^(?:export )?(?:interface|type) (\w+)Leaf(?: extends| =) (\w+)Base\b/gm)].map(
    (m) => [m[1], m[2]],
  ),
);

function lineage(type: string): Set<string> {
  const found = new Set<string>();
  const queue = [type];
  while (queue.length) {
    const next = queue.pop()!;
    if (found.has(next)) continue;
    found.add(next);
    queue.push(...(entries.get(next)?.parents ?? []));
    const alias = aliases.get(next);
    if (alias) queue.push(alias);
  }
  return found;
}

export const typeExists = (type: string) => entries.has(type) || aliases.has(type);
export const isA = (type: string, ancestor: string) => lineage(type).has(ancestor);
export const hasProperty = (type: string, property: string) =>
  [...lineage(type)].some((t) => entries.get(t)?.properties.has(property));
export const enumMemberExists = (iri: string) => source.includes(`"${iri}"`);
