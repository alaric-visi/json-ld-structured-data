/** The schema, in the form that each website platform needs it. */
import { toScriptTag } from './schema/json';

export type Platform = 'wordpress' | 'shopify' | 'squarespace' | 'wix' | 'other';
export type Snippet = { label: string; code: string };

type Node = Record<string, unknown>;

/** What Wix accepts: https://support.wix.com/en/article/troubleshooting-your-structured-data-markup */
export const WIX_MARKUP_LIMIT = 7000;
export const WIX_PAGE_LIMIT = 8000;
export const WIX_MARKUP_COUNT = 5;

/** Shopify themes run on every page, and treat double braces and brace-percent as Liquid. */
function forShopify(json: string): string {
  const safe = json.replace(/\{(?=[{%])/g, '\\u007b');
  return `{% if request.page_type == 'index' %}\n${toScriptTag(safe)}\n{% endif %}`;
}

/** Wix takes one main type in each markup, so supporting nodes move inside the one that uses them. */
function forWix(json: string): Snippet[] {
  const { '@context': context, '@graph': graph } = JSON.parse(json) as { '@context': string; '@graph': Node[] };
  const isMain = (node: Node) => /#(website|webpage|organization)$/.test(String(node['@id']));
  const supporting = new Map(graph.filter((node) => !isMain(node)).map((node) => [node['@id'], node]));
  const embed = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(embed);
    if (typeof value !== 'object' || value === null) return value;
    const node = value as Node;
    const target = Object.keys(node).length === 1 ? supporting.get(node['@id']) : undefined;
    // Described in full once. Later mentions can stay as references.
    if (target) supporting.delete(node['@id']);
    return Object.fromEntries(Object.entries(target ?? node).map(([key, inner]) => [key, embed(inner)]));
  };
  const main = graph.filter(isMain).map(embed) as Node[];
  const names: Record<string, string> = { WebSite: 'website', WebPage: 'homepage', Person: 'person', ImageObject: 'image' };
  return [...main, ...supporting.values()].map((node) => ({
    label: names[String(node['@type'])] ?? 'organisation',
    code: toScriptTag(JSON.stringify({ '@context': context, ...node })).replaceAll('\n', ''),
  }));
}

export function snippetsFor(platform: Platform, json: string): Snippet[] {
  if (platform === 'wix') return forWix(json);
  return [{ label: 'schema', code: platform === 'shopify' ? forShopify(json) : toScriptTag(json) }];
}

/** Why Wix would refuse these, if it would. */
export function wixProblem(snippets: Snippet[]): string | undefined {
  const count = new Intl.NumberFormat('en-GB').format;
  const total = snippets.reduce((sum, { code }) => sum + code.length, 0);
  const long = snippets.find(({ code }) => code.length >= WIX_MARKUP_LIMIT);
  const advice = 'Remove your least important answers until it fits.';
  if (total > WIX_PAGE_LIMIT) return `Your schema is ${count(total)} characters, and Wix allows ${count(WIX_PAGE_LIMIT)} on a page. ${advice}`;
  if (long) return `The ${long.label} markup is ${count(long.code.length)} characters, and Wix needs each one under ${count(WIX_MARKUP_LIMIT)}. ${advice}`;
  if (snippets.length > WIX_MARKUP_COUNT) return `Your schema needs ${snippets.length} markups, and Wix allows ${WIX_MARKUP_COUNT} on a page. Say how each person is connected to the organisation, or remove them.`;
  return undefined;
}

/** Turns off what the two main SEO plugins write, on the homepage only. Does nothing if neither is there. */
export const wordpressCleanup = `add_filter( 'wpseo_json_ld_output', function ( $data ) {
  return is_front_page() ? false : $data;
} );
add_filter( 'rank_math/json_ld', function ( $data ) {
  return is_front_page() ? array() : $data;
}, 99 );`;
