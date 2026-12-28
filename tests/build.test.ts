import { describe, expect, it } from 'vitest';
import { runChecks } from '../src/checks';
import { exampleForm } from '../src/example';
import { newLines } from '../src/lineDiff';
import { blankForm, restoreForm, type FormData } from '../src/model';
import * as options from '../src/options';
import { sections, type Field } from '../src/questions';
import { buildSchema } from '../src/schema/build';
import { toScriptTag } from '../src/schema/json';
import { formatProblem, homepageUrl, isIsoDate, tidyUrl } from '../src/validate';
import { enumMemberExists, hasProperty, isA, typeExists } from './vocabulary';

type Node = Record<string, any>;
const build = (answers: Partial<FormData>) => buildSchema({ ...blankForm, ...answers });
const graph = (answers: Partial<FormData>) => build(answers)['@graph'] as Node[];
const organization = (answers: Partial<FormData>) =>
  graph(answers).find((n) => String(n['@id']).endsWith('#organization'))!;

function visit(value: unknown, callback: (node: Node) => void) {
  if (Array.isArray(value)) value.forEach((v) => visit(v, callback));
  else if (typeof value === 'object' && value !== null) {
    callback(value as Node);
    Object.values(value).forEach((v) => visit(v, callback));
  }
}

const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value]
    : typeof value === 'object' && value !== null ? Object.values(value).flatMap(strings) : [];

/** Every property on every node must belong to that node's type. */
function vocabularyErrors(schema: unknown): string[] {
  const errors: string[] = [];
  visit(schema, (node) => {
    const type = node['@type'];
    if (!type) return;
    if (!typeExists(type)) errors.push(`unknown type ${type}`);
    for (const key of Object.keys(node)) {
      if (key.startsWith('@') || key === 'query-input') continue;
      if (!hasProperty(type, key)) errors.push(`${type}.${key}`);
    }
  });
  for (const text of strings(schema)) {
    if (/^https:\/\/schema\.org\/\w/.test(text) && !enumMemberExists(text)) errors.push(text);
  }
  return errors;
}

const allTypes = options.organizationTypes.flatMap((g) => g.options.map((o) => o.value));

const everyExtra: Partial<FormData> = {
  ...exampleForm,
  faxNumber: '+44 117 496 0001', employees: '18',
  facebook: 'https://facebook.com/x', taxID: '1', leiCode: '529900T8BM49AURSDO55', gln: '1234567890123',
  naics: '455110', tickerSymbol: 'LSE: X', nonprofitStatus: 'UKTrust', iso6523Codes: ['9932:GB1'],
  publishingPrinciples: '/p', correctionsPolicy: '/c', actionableFeedbackPolicy: '/f',
  ownershipFundingInfo: '/o', unnamedSourcesPolicy: '/u', masthead: '/m', missionCoverage: '/mc',
  verificationPolicy: '/v',
};

describe('vocabulary', () => {
  it('is loaded', () => {
    expect(hasProperty('Dentist', 'priceRange')).toBe(true);
    expect(hasProperty('Organization', 'priceRange')).toBe(false);
    expect(typeExists('NotAType')).toBe(false);
  });

  it.each(allTypes)('uses only real properties for %s', (orgType) => {
    expect(vocabularyErrors(build({ ...everyExtra, orgType }))).toEqual([]);
  });

  it('knows which types are local businesses', () => {
    for (const type of allTypes) {
      expect([type, isA(type, 'Organization')]).toEqual([type, true]);
      expect([type, options.isLocalBusiness(type)]).toEqual([type, isA(type, 'LocalBusiness')]);
    }
  });

  it('offers only enumeration members that exist', () => {
    const offered = [
      ...options.days, ...options.contactOptions, ...options.returnCategories, ...options.returnMethods,
      ...options.returnFees, ...options.refundTypes, ...options.tierBenefits,
      ...options.nonprofitStatuses.flatMap((g) => g.options),
    ].map((o) => `https://schema.org/${o.value}`);
    expect(offered.filter((iri) => !enumMemberExists(iri))).toEqual([]);
  });
});

describe('graph', () => {
  it('links the three main nodes, even with no answers', () => {
    expect(build({})).toEqual({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', '@id': '#website', publisher: { '@id': '#organization' } },
        {
          '@type': 'WebPage', '@id': '#webpage', isPartOf: { '@id': '#website' },
          about: { '@id': '#organization' }, mainEntity: { '@id': '#organization' },
        },
        { '@type': 'Organization', '@id': '#organization' },
      ],
    });
  });

  it('defines every node it refers to, once', () => {
    const schema = build(everyExtra);
    const defined = (schema['@graph'] as Node[]).map((n) => n['@id']);
    const referenced: string[] = [];
    visit(schema, (n) => { if (n['@id'] && Object.keys(n).length === 1) referenced.push(n['@id']); });
    expect(new Set(defined).size).toBe(defined.length);
    expect(referenced.filter((id) => !defined.includes(id))).toEqual([]);
  });

  it('leaves no blanks behind', () => {
    visit(build(exampleForm), (node) => {
      for (const [key, value] of Object.entries(node)) {
        expect([key, value]).not.toEqual([key, '']);
        expect([key, value]).not.toEqual([key, []]);
        expect([key, value]).not.toEqual([key, undefined]);
      }
    });
  });

  it('survives any one question being answered alone', () => {
    const sample = (field: Field<any>): unknown => {
      switch (field.kind) {
        case 'toggle': return true;
        case 'choices': return [field.options[0].value];
        case 'list': return ['x'];
        case 'select': return 'x';
        case 'text': return 'x';
        case 'rows': return [{ ...field.blank, id: '1' }];
      }
    };
    for (const field of sections.flatMap((s) => s.groups.flatMap((g) => g.fields))) {
      if (field.name === 'orgType') continue;
      const answers = { [field.name]: sample(field) } as Partial<FormData>;
      expect([field.name, vocabularyErrors(build(answers)).filter((e) => !e.endsWith('/x'))]).toEqual([field.name, []]);
      expect(() => runChecks({ ...blankForm, ...answers })).not.toThrow();
    }
  });

  it('gives people with the same name different ids', () => {
    const person = { ...exampleForm.people[0], name: 'José Núñez' };
    const ids = graph({ people: [person, { ...person, id: '2' }] }).filter((n) => n['@type'] === 'Person').map((n) => n['@id']);
    expect(ids).toEqual(['#person-jose-nunez', '#person-jose-nunez-2']);
  });
});

describe('organization', () => {
  it('puts hours and position on a linked place unless it is a local business', () => {
    const online = organization(exampleForm);
    expect(online.geo).toBeUndefined();
    expect(online.priceRange).toBeUndefined();
    expect(online.location[0].openingHoursSpecification).toHaveLength(2);

    const shop = organization({ ...exampleForm, orgType: 'HomeGoodsStore' });
    expect(shop.geo.latitude).toBe(51.44936);
    expect(shop.openingHoursSpecification[1]).toMatchObject({ opens: '00:00', closes: '00:00' });
    expect(shop.location.name).toBe('Tidewater warehouse');
  });

  it('prefers an exact headcount to a range', () => {
    const range = { employeesMin: '10', employeesMax: '25' };
    expect(organization(range).numberOfEmployees).toEqual({ '@type': 'QuantitativeValue', minValue: 10, maxValue: 25 });
    expect(organization({ ...range, employees: '18' }).numberOfEmployees.value).toBe(18);
  });

  it('repeats known identifiers in ISO 6523 form', () => {
    expect(organization({ duns: '15-048-3782' }).iso6523Code).toBe('0060:150483782');
  });

  it('splits delivery either side of a free-delivery threshold', () => {
    const [paid, free] = organization(exampleForm).hasShippingService.shippingConditions;
    expect(paid.orderValue).toMatchObject({ minValue: 0, maxValue: 59.99 });
    expect(paid.shippingRate.value).toBe(4.95);
    expect(free.orderValue).toMatchObject({ minValue: 60 });
    expect(free.shippingRate.value).toBe(0);
  });

  it('drops return details that contradict the policy', () => {
    const policy = organization({ ...exampleForm, returnCategory: 'MerchantReturnNotPermitted' }).hasMerchantReturnPolicy;
    expect(Object.keys(policy)).toEqual(['@type', 'applicableCountry', 'returnPolicyCategory', 'merchantReturnLink']);
  });
});

describe('input handling', () => {
  it('tidies addresses', () => {
    expect(homepageUrl('example.com')).toBe('https://example.com/');
    expect(homepageUrl('https://example.com/?utm=1#top')).toBe('https://example.com/');
    expect(homepageUrl('exam')).toBeUndefined();
    expect(tidyUrl('/logo.png', 'https://example.com/')).toBe('https://example.com/logo.png');
    expect(tidyUrl('/logo.png')).toBe('/logo.png');
  });

  it('checks formats', () => {
    expect(isIsoDate('2015')).toBe(true);
    expect(isIsoDate('2015-02-30')).toBe(false);
    expect(formatProblem('tel', '0117 496 0000')).toBeDefined();
    expect(formatProblem('tel', '+44 117 496 0000')).toBeUndefined();
    expect(formatProblem('url', 'javascript:alert(1)')).toBeDefined();
    expect(formatProblem('searchUrl', '/search?q={search_term_string}')).toBeUndefined();
  });

  it('keeps an answer from closing the script tag', () => {
    const tag = toScriptTag(JSON.stringify(build({ orgName: '</script><script>alert(1)</script>' })));
    expect(tag.match(/<\/script>/g)).toHaveLength(1);
    const body = tag.split('\n').slice(1, -1).join('\n');
    expect(JSON.parse(body)['@graph'][2].name).toBe('</script><script>alert(1)</script>');
  });

  it('ignores saved answers of the wrong shape', () => {
    expect(restoreForm({ orgName: 'A', awards: 'oops', extra: 1 })).toEqual({ ...blankForm, orgName: 'A' });
    expect(restoreForm(null)).toEqual(blankForm);
  });
});

describe('checks', () => {
  it('stays quiet until there is an answer', () => {
    expect(runChecks(blankForm)).toEqual([]);
  });

  it('finds nothing wrong with the example', () => {
    expect(runChecks(exampleForm)).toEqual([]);
  });

  it('asks for the essentials', () => {
    const fixes = runChecks({ ...blankForm, orgType: 'Bakery', slogan: 'Fresh' }).filter((c) => c.level === 'fix');
    expect(fixes.map((c) => c.fieldId)).toEqual(['siteUrl', 'siteName', 'orgName', 'street']);
  });

  it('points at the entry that is incomplete', () => {
    const [check] = runChecks({ ...exampleForm, brands: [{ id: 'z', name: '', url: 'https://a.example.com', logo: '' }] });
    expect(check).toMatchObject({ fieldId: 'brands-z-name', sectionId: 'people' });
  });
});

describe('highlighting', () => {
  it('marks a repeated line where it was added', () => {
    expect([...newLines('a\nTue\nb\nMon\nc', 'a\nMon,\nTue\nb\nMon\nc')]).toEqual([1]);
  });

  it('marks each separate change, and nothing when a line is removed', () => {
    expect([...newLines('x\nk\ny', 'x2\nk\ny2')]).toEqual([0, 2]);
    expect([...newLines('a\nb\nc', 'a\nc')]).toEqual([]);
  });
});
