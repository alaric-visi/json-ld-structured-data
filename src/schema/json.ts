export type Json = string | number | boolean | Json[] | JsonObject;
export type JsonObject = { [key: string]: Json };
export type Draft = string | number | boolean | undefined | Draft[] | { [key: string]: Draft };

/** Reference to another node in the graph. */
export const ref = (id: string) => ({ '@id': id });

const enumMember = (name: string) => (name ? `https://schema.org/${name}` : undefined);
export const enumValue = enumMember;
export const enumValues = (names: string[]) => names.map(enumMember);

/**
 * Remove everything the user has not answered: blanks, empty lists, and objects
 * left with nothing but a @type. A list of one is unwrapped, as JSON-LD treats
 * the two alike and it reads better.
 */
export function prune(draft: Draft): Json | undefined {
  if (draft === undefined) return undefined;
  if (typeof draft === 'string') return draft.trim() || undefined;
  if (typeof draft !== 'object') return draft;

  if (Array.isArray(draft)) {
    const kept = draft.map(prune).filter((item) => item !== undefined);
    if (kept.length === 0) return undefined;
    return kept.length === 1 ? kept[0] : kept;
  }

  const kept: JsonObject = {};
  for (const [key, value] of Object.entries(draft)) {
    const pruned = prune(value);
    if (pruned !== undefined) kept[key] = pruned;
  }
  const keys = Object.keys(kept);
  return keys.length === 0 || (keys.length === 1 && keys[0] === '@type') ? undefined : kept;
}

/** Wrap the graph for pasting into a page's head. */
export function toScriptTag(json: string): string {
  // Escaping "<" stops an answer containing "</script>" from ending the tag early.
  return `<script type="application/ld+json">\n${json.replaceAll('<', '\\u003c')}\n</script>`;
}
