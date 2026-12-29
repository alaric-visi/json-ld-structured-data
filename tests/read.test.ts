import { describe, expect, it } from 'vitest';
import { exampleForm } from '../src/example';
import { blankForm, type FormData } from '../src/model';
import * as options from '../src/options';
import { buildSchema } from '../src/schema/build';
import { asCountry, asDay, asHoursLine, asLanguage, asTime } from '../src/schema/convert';
import { toScriptTag } from '../src/schema/json';
import { withCountryCode } from '../src/schema/phone';
import { readSchema, type Imported } from '../src/schema/read';
import { formatProblem } from '../src/validate';
import { everyExtra } from './everyExtra';

const read = (schema: unknown): Imported => {
  const result = readSchema(typeof schema === 'string' ? schema : JSON.stringify(schema));
  if ('problem' in result) throw new Error(result.problem);
  return result;
};
const org = (properties: object, type: unknown = 'Organization') =>
  read({ '@context': 'https://schema.org', '@type': type, name: 'Acme', url: 'https://acme.test', ...properties });
const script = (schema: unknown) => toScriptTag(JSON.stringify(schema, null, 2));
const left = (result: Imported) => result.leftOut.map(({ path, value }) => `${path}: ${value}`);
const problem = (text: string) => {
  const result = readSchema(text);
  return 'problem' in result ? result.problem : undefined;
};

const allTypes = options.organizationTypes.flatMap((g) => g.options.map((o) => o.value));

describe('reading schema this app wrote', () => {
  const roundTrip = (answers: Partial<FormData>) => {
    const schema = buildSchema({ ...blankForm, ...answers });
    const result = read(script(schema));
    expect(buildSchema(result.data)).toEqual(schema);
    expect(left(result)).toEqual([]);
    return result.data;
  };

  it('brings the example back unchanged', () => {
    const { people, ...data } = roundTrip(exampleForm);
    expect(data.orgName).toBe(exampleForm.orgName);
    expect(people.map((p) => p.name)).toEqual(exampleForm.people.map((p) => p.name));
  });

  it.each(allTypes)('brings every answer back for %s', (orgType) => {
    roundTrip({ ...everyExtra, orgType });
  });

  it.each(['Corporation', 'Bakery', 'NewsMediaOrganization'])('brings back any one answer alone, or all but one, for %s', (orgType) => {
    const { orgName, ...others } = { ...blankForm, ...everyExtra, orgType };
    for (const name of Object.keys(others) as Array<keyof FormData>) {
      roundTrip({ orgType, orgName, [name]: { ...blankForm, ...everyExtra }[name] });
      roundTrip({ orgName, ...others, [name]: blankForm[name] });
    }
  });
});

describe('reading schema from elsewhere', () => {
  // The shape that Yoast SEO writes.
  const yoast = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage', '@id': 'https://acme.test/', url: 'https://acme.test/', name: 'Home - Acme',
        isPartOf: { '@id': 'https://acme.test/#website' }, about: { '@id': 'https://acme.test/#organization' },
        primaryImageOfPage: { '@id': 'https://acme.test/#primaryimage' }, image: { '@id': 'https://acme.test/#primaryimage' },
        thumbnailUrl: 'https://acme.test/hero.jpg', datePublished: '2020-01-02T09:00:00+00:00', dateModified: '2024-05-06T10:11:12+00:00',
        description: 'We make things.', breadcrumb: { '@id': 'https://acme.test/#breadcrumb' }, inLanguage: 'en-GB',
        potentialAction: [{ '@type': 'ReadAction', target: ['https://acme.test/'] }],
      },
      {
        '@type': 'ImageObject', inLanguage: 'en-GB', '@id': 'https://acme.test/#primaryimage', url: 'https://acme.test/hero.jpg',
        contentUrl: 'https://acme.test/hero.jpg', width: 1200, height: 630,
      },
      { '@type': 'BreadcrumbList', '@id': 'https://acme.test/#breadcrumb', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home' }] },
      {
        '@type': 'WebSite', '@id': 'https://acme.test/#website', url: 'https://acme.test/', name: 'Acme', description: '',
        publisher: { '@id': 'https://acme.test/#organization' }, inLanguage: 'en-GB',
        potentialAction: [{
          '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: 'https://acme.test/?s={search_term_string}' },
          'query-input': { '@type': 'PropertyValueSpecification', valueRequired: true, valueName: 'search_term_string' },
        }],
      },
      {
        '@type': 'Organization', '@id': 'https://acme.test/#organization', name: 'Acme', url: 'https://acme.test/',
        logo: {
          '@type': 'ImageObject', inLanguage: 'en-GB', '@id': 'https://acme.test/#/schema/logo/image/', url: 'https://acme.test/logo.png',
          contentUrl: 'https://acme.test/logo.png', width: 512, height: 512, caption: 'Acme',
        },
        image: { '@id': 'https://acme.test/#/schema/logo/image/' },
        sameAs: ['https://www.facebook.com/acme', 'https://x.com/acme', 'https://example.org/acme'],
      },
    ],
  };

  it('understands a plugin’s graph', () => {
    const result = read(yoast);
    expect(result.data).toMatchObject({
      siteUrl: 'https://acme.test/', siteName: 'Acme', language: 'en-GB', searchUrl: 'https://acme.test/?s={search_term_string}',
      pageTitle: 'Home - Acme', pageDescription: 'We make things.', pageImage: 'https://acme.test/hero.jpg', pageImageWidth: '1200',
      datePublished: '2020-01-02', dateModified: '2024-05-06', orgName: 'Acme', logo: 'https://acme.test/logo.png', logoWidth: '512',
      images: [], facebook: 'https://www.facebook.com/acme', x: 'https://x.com/acme', otherProfiles: ['https://example.org/acme'],
    });
    expect(left(result)).toEqual(['WebPage.potentialAction: https://acme.test/', 'BreadcrumbList: 1, Home']);
  });

  it('reads every script in a page’s source, and skips the rest', () => {
    const page = `<html><script>var a = {"@type":"Organization","name":"Wrong"}</script>
      <script type='application/ld+json' class="x">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'WebSite', url: 'https://acme.test', name: 'Site' })}</script>
      <SCRIPT TYPE="application/ld+json">${JSON.stringify([{ '@type': 'http://schema.org/Bakery', name: 'Acme &amp; Sons', telephone: '+44 1' }])}</SCRIPT></html>`;
    expect(read(page).data).toMatchObject({ siteName: 'Site', siteUrl: 'https://acme.test', orgType: 'Bakery', orgName: 'Acme & Sons', telephone: '+44 1' });
  });

  it('forgives a trailing comma, a comment and a line break inside text', () => {
    expect(read('<script type="application/ld+json">//<![CDATA[\n{"@type":"Organization","name":"A,}\nB",}\n//]]></script>').data.orgName).toBe('A,} B');
  });

  it('reads a local business written the short way', () => {
    const result = org({
      telephone: '+44 117 496 0000', openingHours: ['Mo-Fr 09:00-17:00', 'Sa 10:00-14:00'], paymentAccepted: 'Cash, Credit Card',
      address: { '@type': 'PostalAddress', streetAddress: '1 High St', addressLocality: 'Bristol', addressCountry: 'United Kingdom' },
      geo: { latitude: 51.4, longitude: '-2.5' }, priceRange: '££', founder: 'Jane Smith', brand: 'Acme Gold',
      contactPoint: { '@type': 'ContactPoint', contactType: 'sales', email: 'mailto:a@acme.test', availableLanguage: ['English', 'French'] },
    }, ['LocalBusiness', 'Dentist']);
    expect(result.data).toMatchObject({
      orgType: 'Dentist', street: '1 High St', country: 'GB', latitude: '51.4', longitude: '-2.5', paymentAccepted: ['Cash', 'Credit Card'],
      openingHours: [
        { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '17:00' },
        { days: ['Saturday'], opens: '10:00', closes: '14:00' },
      ],
      people: [{ name: 'Jane Smith', roles: ['founder'] }], brands: [{ name: 'Acme Gold' }],
      contactPoints: [{ contactType: 'sales', email: 'a@acme.test', availableLanguage: ['en', 'fr'] }],
    });
    expect(left(result)).toEqual([]);
  });

  it('puts days with the same hours together', () => {
    const day = (name: string, opens = '9:00') => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: `http://schema.org/${name}`, opens, closes: '17:00:00' });
    const { openingHours } = org({ openingHoursSpecification: [day('Monday'), day('Tuesday'), day('Friday', '10:00')] }, 'Store').data;
    expect(openingHours.map((r) => [r.days, r.opens, r.closes])).toEqual([[['Monday', 'Tuesday'], '09:00', '17:00'], [['Friday'], '10:00', '17:00']]);
  });

  it('joins two descriptions of the same organisation, but not of different ones', () => {
    const result = read([
      { '@type': 'Organization', name: 'Acme', url: 'https://acme.test', logo: '/logo.png' },
      { '@type': 'Dentist', name: 'Acme', telephone: '+44 117 496 0000' },
      { '@type': 'Organization', name: 'Another', url: 'https://another.test', telephone: '+44 1' },
    ]);
    expect(result.data).toMatchObject({ orgType: 'Dentist', logo: '/logo.png', telephone: '+44 117 496 0000' });
    expect(left(result)).toEqual(['Organization: Another']);
  });

  it('prefers the organisation that publishes the website', () => {
    expect(read([
      { '@type': 'Organization', name: 'Agency', url: 'https://agency.test', telephone: '1', email: 'x@y.test', slogan: 'Hi' },
      { '@type': 'WebSite', url: 'https://acme.test', publisher: { '@type': 'Organization', name: 'Acme' } },
    ]).data.orgName).toBe('Acme');
  });
});

// Each of these is a habit found on real homepages, with made-up details.
describe('reading what real homepages do', () => {
  const site = { '@type': 'WebSite', name: 'Acme', url: 'https://acme.test' };
  const address = (streetAddress: string, addressCountry = 'GB') => ({ '@type': 'PostalAddress', streetAddress, addressCountry });

  it('turns departments and branches into other sites', () => {
    const result = read([
      {
        '@type': 'Organization', '@id': '#org', name: 'Acme', url: 'https://acme.test', address: [address('1 High St'), { ...address('2 Rue Neuve', 'France'), name: 'Paris' }],
        department: [{ '@type': 'Restaurant', name: 'Leeds', address: address('3 Low Row', 'England'), servesCuisine: 'Thai' }, { '@type': 'Store', name: 'Online' }],
      },
      { '@type': ['EventVenue', 'Restaurant'], name: 'York', telephone: '+44 1', address: address('4 Mid St'), parentOrganization: { '@id': '#org' } },
    ]);
    expect(result.data.street).toBe('1 High St');
    expect(result.data.locations).toMatchObject([
      { name: 'Paris', street: '2 Rue Neuve', country: 'FR' }, { name: 'Leeds', street: '3 Low Row', country: 'GB' },
      { name: 'York', street: '4 Mid St', telephone: '+44 1' },
    ]);
    expect(left(result)).toEqual(['Organization.department.servesCuisine: Thai', 'Organization.department: Online']);
  });

  it('does not list the main address again as another site', () => {
    const result = org({ address: address('1 High St'), location: { '@type': 'Place', address: address('1 High St') } });
    expect(result.data).toMatchObject({ street: '1 High St', locations: [] });
  });

  it('understands retired plural names', () => {
    const result = org({ founder: 'Ann', founders: [{ '@type': 'Person', name: 'Bob' }], awards: 'Best' });
    expect(result.data).toMatchObject({ people: [{ name: 'Ann' }, { name: 'Bob' }], awards: ['Best'] });
    expect(left(result)).toEqual([]);
  });

  it('finds a site search on the organisation, whatever its words are called', () => {
    const potentialAction = { '@type': 'SearchAction', target: 'https://acme.test/?q={query}', 'query-input': 'required name=query' };
    expect(org({ potentialAction }).data.searchUrl).toBe('https://acme.test/?q={search_term_string}');
  });

  it('finds a rating that stands alone but is about the organisation', () => {
    const rating = (name: string) => ({ '@type': 'AggregateRating', ratingValue: 4.8, reviewCount: 90, itemReviewed: { '@type': 'Organization', name } });
    const acme = { '@type': 'Organization', name: 'Acme', url: 'https://acme.test' };
    expect(read([rating('Acme'), acme]).data).toMatchObject({ ratingValue: '4.8', ratingCount: '90' });
    expect(read([rating('Another'), acme]).data.ratingValue).toBe('');
  });

  it('does not take serving England to mean serving the whole UK', () => {
    const contactPoint = { contactType: 'sales', email: 'a@acme.test', areaServed: ['England', 'United Kingdom'] };
    const result = org({ contactPoint });
    expect(result.data.contactPoints[0].areaServed).toEqual(['GB']);
    expect(left(result)).toEqual(['Organization.contactPoint.areaServed: England']);
  });

  it('lists an address for the homepage that is not a full one', () => {
    const result = org({ url: '/' });
    expect(result.data.siteUrl).toBe('');
    expect(left(result)).toEqual(['Organization.url: /']);
  });

  it('joins up text that was wrapped onto another line', () => {
    const wrapped = '{"@type":"Organization","name":"Acme  \n Ltd","logo":"https://acme.test/lo  \n   go.png"}';
    expect(read(wrapped).data).toMatchObject({ orgName: 'Acme Ltd', logo: 'https://acme.test/logo.png' });
  });

  it('gives the organisation the profiles listed for its website', () => {
    const result = read([{ ...site, sameAs: ['https://x.com/acme'], telephone: '+44 1' }, { '@type': 'Organization', name: 'Acme', telephone: '+44 2' }]);
    expect(result.data).toMatchObject({ x: 'https://x.com/acme', telephone: '+44 2' });
    expect(left(result)).toEqual(['WebSite.telephone: +44 1']);
  });

  it('copes with a website and organisation that share an @id', () => {
    const result = read([{ ...site, '@id': 'https://acme.test', inLanguage: 'en-GB' }, { ...site, '@id': 'https://acme.test', '@type': 'Bakery', telephone: '+44 1' }]);
    expect(result.data).toMatchObject({ siteName: 'Acme', orgName: 'Acme', orgType: 'Bakery', language: 'en-GB', telephone: '+44 1' });
    expect(left(result)).toEqual([]);
  });

  it('says nothing of differences that make no difference', () => {
    const page = { '@type': 'WebPage', name: 'Home', headline: 'Home', url: 'https://acme.test/', mainEntityOfPage: 'https://acme.test', isPartOf: 'http://acme.test' };
    const parentOrganization = { '@type': 'Organization', name: 'Big', legalName: 'Big', url: 'https://big.test', sameAs: 'https://big.test/' };
    expect(left(read([site, page, { '@type': 'Organization', name: 'Acme', url: 'http://www.acme.test/', parentOrganization }]))).toEqual([]);
  });

  it('reads a founding place given only as an address, and curly quotes', () => {
    const founded = { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Tring', addressCountry: 'England' } };
    expect(org({ foundingLocation: founded, slogan: 'Bristol&rsquo;s &pound;1 &unknown;' }).data)
      .toMatchObject({ foundingLocation: 'Tring, England', slogan: 'Bristol’s £1 &unknown;' });
  });
});

describe('what could not be carried over', () => {
  it('lists properties that no question asks for', () => {
    expect(left(org({ knowsAbout: 'Tea', department: { '@type': 'Store', name: 'Shop' }, funder: 'Bank', address: { streetAddress: '1', postOfficeBoxNumber: '7' } })))
      .toEqual(expect.arrayContaining(['Organization.department: Shop', 'Organization.funder: Bank', 'Organization.address.postOfficeBoxNumber: 7']));
  });

  it('lists values that no answer can hold', () => {
    const result = org({ telephone: ['+44 1', '+44 2'], address: { streetAddress: '1', addressCountry: 'Atlantis' }, openingHours: 'whenever' });
    expect(result.data).toMatchObject({ telephone: '+44 1', street: '1', country: '' });
    expect(left(result).sort()).toEqual([
      'Organization.address.addressCountry: Atlantis', 'Organization.openingHours: whenever', 'Organization.telephone: +44 2',
    ]);
  });

  it('lists the disagreement when two descriptions differ', () => {
    const same = { '@type': 'Organization', name: 'Acme', url: 'https://acme.test' };
    expect(left(read([{ ...same, telephone: '+44 1', email: 'a@b.test' }, { ...same, telephone: '+44 2' }]))).toEqual(['Organization.telephone: +44 2']);
  });

  it('describes something without a name by what it says', () => {
    const review = { '@type': 'Review', reviewBody: 'Lovely', reviewRating: { '@type': 'Rating', ratingValue: 5 } };
    const holidays = { dayOfWeek: 'PublicHolidays', opens: '10:00', closes: '12:00' };
    expect(left(org({ review, openingHoursSpecification: holidays })))
      .toEqual(['Organization.openingHoursSpecification: PublicHolidays, 10:00, 12:00', 'Organization.review: Lovely, 5']);
  });

  it('lists a block that could not be read beside one that could', () => {
    const page = '<script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script><script type="application/ld+json">{oops</script>';
    expect(left(read(page))).toEqual(['Unreadable block: Not valid JSON']);
  });

  it('lists a price range that this type is not asked about', () => {
    expect(left(org({ priceRange: '££' }))).toEqual(['Organization.priceRange: ££']);
  });

  it('never loses a value without saying so', () => {
    // Each text value is unique, so it must turn up in the answers or the list.
    const fields = ['legalName', 'slogan', 'award', 'keywords', 'funder', 'sponsor', 'vatID', 'department', 'review', 'event', 'alumni', 'knowsAbout', 'memberOf', 'identifier', 'subOrganization', 'location', 'brand', 'member', 'employee'];
    for (const field of fields) {
      for (const make of [(v: string) => v, (v: string) => [v, `${v}-b`], (v: string) => ({ '@type': 'Thing', name: v }), (v: string) => ({ name: v, strange: `${v}-c` })]) {
        const value = make(`zz-${field}`);
        const result = org({ [field]: value });
        const kept = JSON.stringify(result);
        for (const text of JSON.stringify(value).match(/zz-[\w-]+/g)!) {
          // A thing left out whole is listed by its name alone.
          if (text.endsWith('-c') && left(result).includes(`Organization.${field}: zz-${field}`)) continue;
          expect(kept, `${field} ${JSON.stringify(value)}`).toContain(text);
        }
      }
    }
  });
});

describe('text that cannot be used', () => {
  it('says what is wrong', () => {
    expect(problem('')).toMatch(/no JSON-LD/);
    expect(problem('hello')).toMatch(/no JSON-LD/);
    expect(problem('<html><script>var a = {}</script></html>')).toMatch(/no JSON-LD/);
    expect(problem('{"@type": "Organization", "name": ')).toMatch(/valid JSON/);
    expect(problem('{"@type":"Article","headline":"x"}')).toMatch(/It’s about: Article\./);
    expect(problem('{}')).toMatch(/doesn’t describe/);
    expect(problem('{"@type":"Organization"}')).toMatch(/doesn’t describe/);
  });

  it('never throws, whatever is where it should not be', () => {
    const junk = [null, 7, true, '', 'x', [], {}, [null], [[]], [{}], { '@id': '#organization' }, { '@type': 7 }, { '@type': 'Offer', name: {} }, { '@value': [1] }];
    const schema = buildSchema({ ...blankForm, ...everyExtra } as FormData) as Record<string, any>;
    const spoil = (node: any, path: string[]): void => {
      for (const key of Object.keys(node)) {
        const kept = node[key];
        for (const value of junk) {
          node[key] = value;
          expect(() => readSchema(JSON.stringify(schema)), [...path, key].join('.')).not.toThrow();
        }
        node[key] = kept;
        if (typeof kept === 'object' && kept !== null) spoil(kept, [...path, key]);
      }
    };
    spoil(schema, []);
  }, 60_000);

  it('copes with things that refer to each other in circles', () => {
    expect(() => read({ '@graph': [
      { '@type': 'Organization', '@id': '#a', name: 'A', parentOrganization: { '@id': '#a' }, subOrganization: { '@id': '#b' }, hasOfferCatalog: { '@id': '#c' } },
      { '@type': 'Organization', '@id': '#b', name: 'B', parentOrganization: { '@id': '#a' } },
      { '@type': 'OfferCatalog', '@id': '#c', name: 'C', itemListElement: { '@id': '#c' } },
    ] })).not.toThrow();
  });
});

describe('country codes for phone numbers', () => {
  it('are added in the way each country writes them', () => {
    const cases = [
      ['020 7946 0000', 'GB', '+44 20 7946 0000'], ['(0117) 496 0000', 'GB', '+44 117 496 0000'], ['01174960000', 'GB', '+44 1174960000'],
      ['0044 117 496 0000', 'GB', '+44 117 496 0000'], ['0800 123 4567', 'GB', '+44 800 123 4567'], ['01534 496000', 'JE', '+44 1534 496000'],
      ['(617) 555-0100', 'US', '+1 617 555-0100'], ['1-800-555-0100', 'US', '+1 800-555-0100'], ['617.555.0100', 'CA', '+1 617.555.0100'],
      ['01 99 00 12 34', 'FR', '+33 1 99 00 12 34'], ['030/12345678', 'DE', '+49 30 12345678'], ['06 1234 5678', 'IT', '+39 06 1234 5678'],
      ['912 345 678', 'ES', '+34 912 345 678'],
    ];
    for (const [number, country, full] of cases) {
      expect(withCountryCode(number, country), number).toBe(full);
      expect(formatProblem('tel', full), full).toBeUndefined();
    }
  });

  it('are not guessed at', () => {
    const cases = [
      ['+44 117 496 0000', 'GB'], ['+33 1 99 00 12 34', 'GB'], ['0033 1 99 00 12 34', 'GB'], ['020 7946 0000', ''], ['020 7946 0000', 'US'],
      ['101', 'GB'], ['0117 496 0000 ext 5', 'GB'], ['1-800-FLOWERS', 'US'], ['020 7946 0000 / 020 7946 0001', 'GB'], ['1300 123 456', 'AU'],
      ['022 1234567', 'BR'], ['', 'GB'], ['constructor', 'constructor'],
    ];
    for (const [number, country] of cases) expect(withCountryCode(number, country), `${number} ${country}`).toBe(number);
  });

  it('come from the address that each number belongs to', () => {
    const at = (addressCountry?: string) => ({ '@type': 'PostalAddress', streetAddress: '1', addressCountry });
    const number = '01 99 00 12 34';
    const result = org({
      telephone: '0117 496 0000', address: at('GB'),
      location: [{ '@type': 'Place', name: 'Paris', telephone: number, address: at('FR') }, { '@type': 'Place', name: 'Unsaid', telephone: number, address: at() }],
      contactPoint: [{ contactType: 'sales', telephone: '0117 496 0001' }, { contactType: 'export', telephone: number, areaServed: 'FR' }],
    });
    expect(result.data.telephone).toBe('+44 117 496 0000');
    expect(result.data.locations.map((site) => site.telephone)).toEqual(['+33 1 99 00 12 34', number]);
    expect(result.data.contactPoints.map((contact) => contact.telephone)).toEqual(['+44 117 496 0001', number]);
    expect(result.codesAdded).toBe(3);
    expect(org({ contactPoint: { contactType: 'sales', telephone: number, areaServed: 'FR' } }).data.contactPoints[0].telephone).toBe('+33 1 99 00 12 34');
  });
});

describe('single values', () => {
  it('reads times', () => {
    expect(['9:00', '09:00:00', '9am', '5:30 PM', '12am', '0900', '24:00', '09:00+01:00', '25:00', 'x', ''].map(asTime))
      .toEqual(['09:00', '09:00', '09:00', '17:30', '00:00', '09:00', '23:59', '09:00', undefined, undefined, undefined]);
  });

  it('reads days', () => {
    expect(['Mo', 'tues', 'https://schema.org/Friday', 'PublicHolidays', 'M'].map(asDay)).toEqual(['Monday', 'Tuesday', 'Friday', undefined, undefined]);
  });

  it('reads lines of opening hours', () => {
    expect(asHoursLine('Sa-Mo 10:00-12:00, 13:00-16:00')).toEqual([
      { days: ['Monday', 'Saturday', 'Sunday'], opens: '10:00', closes: '12:00' },
      { days: ['Monday', 'Saturday', 'Sunday'], opens: '13:00', closes: '16:00' },
    ]);
    expect(asHoursLine('Mo,We 10:00-16:00')?.[0].days).toEqual(['Monday', 'Wednesday']);
    expect(asHoursLine('Mo - Fr 09:00 - 17:00')?.[0].days).toHaveLength(5);
    for (const text of ['Monday', 'Mo-Fr', 'Xx 09:00-17:00', 'Mo 09:00', '09:00-17:00', 'Mo-We-Fr 09:00-10:00']) expect(asHoursLine(text), text).toBeUndefined();
  });

  it('reads countries and languages', () => {
    expect(['GB', 'gb', 'United Kingdom', 'UK', 'USA', 'Narnia'].map(asCountry)).toEqual(['GB', 'GB', 'GB', 'GB', 'US', undefined]);
    expect(['en', 'en_GB', 'English', 'Welsh', 'Klingon language'].map(asLanguage)).toEqual(['en', 'en-GB', 'en', 'cy', undefined]);
  });
});
