import { describe, expect, it } from 'vitest';
import { exampleForm } from '../src/example';
import { snippetsFor, wixProblem } from '../src/install';
import { blankForm, type FormData } from '../src/model';
import { buildSchema } from '../src/schema/build';
import { readSchema } from '../src/schema/read';
import { everyExtra } from './everyExtra';

const jsonFor = (answers: Partial<FormData>) => JSON.stringify(buildSchema({ ...blankForm, ...answers }), null, 2);
const parse = (code: string) => JSON.parse(code.replace(/^[^]*?<script[^>]*>/, '').replace(/<\/script>[^]*$/, ''));

describe('schema for each platform', () => {
  it('is one script tag for most', () => {
    for (const platform of ['wordpress', 'squarespace', 'other'] as const) {
      const [snippet, ...others] = snippetsFor(platform, jsonFor(exampleForm));
      expect(others).toEqual([]);
      expect(snippet.code).toMatch(/^<script type="application\/ld\+json">/);
      expect(parse(snippet.code)).toEqual(buildSchema(exampleForm));
    }
  });

  it('keeps to the homepage on Shopify, and cannot be mistaken for Liquid', () => {
    const answers = { orgName: 'A {{ shop.name }} {% raw %} {{{ B', siteUrl: 'https://acme.test' };
    const [{ code }] = snippetsFor('shopify', jsonFor(answers));
    const [first, ...rest] = code.split('\n');
    expect(first).toBe("{% if request.page_type == 'index' %}");
    expect(rest.pop()).toBe('{% endif %}');
    expect(rest.join('\n')).not.toMatch(/\{[{%]/);
    expect(parse(rest.join('\n'))).toEqual(buildSchema({ ...blankForm, ...answers }));
  });

  it.each([['the example', exampleForm], ['every answer', { ...blankForm, ...everyExtra }]])('says the same split up for Wix, with %s', (_, form) => {
    const snippets = snippetsFor('wix', jsonFor(form));
    expect(snippets.map((s) => s.label)).toEqual(['website', 'homepage', 'organisation']);
    for (const { code } of snippets) {
      expect(code).toMatch(/^<script type="application\/ld\+json">\{"@context":[^\n<]*<\/script>$/);
      expect(parse(code)['@type']).toEqual(expect.any(String));
    }
    const result = readSchema(snippets.map((s) => s.code).join('\n'));
    if ('problem' in result) throw new Error(result.problem);
    expect(buildSchema(result.data)).toEqual(buildSchema(form));
    expect(result.leftOut).toEqual([]);
  });

  it('warns when Wix would refuse it', () => {
    const markup = (length: number, label = 'organisation') => ({ label, code: 'x'.repeat(length) });
    expect(wixProblem(snippetsFor('wix', jsonFor(exampleForm)))).toMatch(/Wix allows 8,000 on a page/);
    expect(wixProblem([markup(7000)])).toMatch(/organisation markup is 7,000 characters/);
    expect(wixProblem(Array.from({ length: 6 }, () => markup(10)))).toMatch(/needs 6 markups/);
    expect(wixProblem([markup(6999), markup(1001)])).toBeUndefined();
  });
});
