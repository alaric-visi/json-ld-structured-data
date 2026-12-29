import { isEmpty, blankForm, type FormData, type HoursRow, type LocationRow, type OfferingRow, type PersonRow, type ShippingRow } from '../model';
import * as options from '../options';
import { newId, restoreForm } from '../saved';
import { homepageUrl, toNumber } from '../validate';
import {
  asAddressCountry, asCountry, asDate, asDay, asEmail, asHoursLine, asLanguage, asMember, asName, asPlace, asQuantity, asText, asTime, asUrl,
  type Convert,
} from './convert';
import { addCountryCodes } from './phone';
import { blocksIn, isObject, listOf, parseBlock, topLevel, typesOf, visitObjects, type Values } from './parse';

/** Something in the schema that no question asks for, or no answer can hold. */
export type LeftOut = { path: string; value: string };
export type Imported = { data: FormData; answers: number; codesAdded: number; leftOut: LeftOut[] };

const orgTypes = new Set(options.organizationTypes.flatMap((group) => group.options.map((o) => o.value)));
const nonprofitStatuses = options.nonprofitStatuses.flatMap((group) => group.options);

/** Types that share properties with organizations, but are not one. */
const otherTypes = new Set([
  'WebSite', 'Person', 'Place', 'Product', 'Brand', 'Service', 'Event', 'Offer', 'ImageObject', 'PostalAddress',
]);
const businessClues = [
  'priceRange', 'openingHours', 'paymentAccepted', 'legalName', 'contactPoint', 'logo', 'foundingDate', 'founder',
];
const premisesKeys = ['geo', 'hasMap', 'openingHoursSpecification', 'openingHours', 'amenityFeature'];

/**
 * Turn existing schema into answers: the reverse of build.ts. Whatever this app
 * wrote comes back unchanged. Anything else is matched as closely as it can be,
 * and what has no place in the answers is listed rather than quietly lost.
 */
export function readSchema(text: string): Imported | { problem: string } {
  const blocks = blocksIn(text).map(parseBlock);
  const parsed = blocks.filter((block) => block !== undefined);
  if (parsed.length === 0) {
    return {
      problem: blocks.length > 0 && /[{[]/.test(text)
        ? 'That isn’t valid JSON. Check that you copied all of it, from the first bracket to the last.'
        : 'There’s no JSON-LD schema in that text.',
    };
  }
  const graph = new Graph(parsed);
  if (parsed.length < blocks.length) graph.leave('Unreadable block', 'Not valid JSON');
  const { data, codesAdded } = addCountryCodes(restoreForm(readAnswers(graph)));
  const answers = Object.entries(data).filter(([name, value]) =>
    name === 'orgType' ? value !== blankForm.orgType : !isEmpty(value)).length;
  if (answers === 0) {
    const types = [...new Set(graph.roots.flatMap(typesOf))].slice(0, 5).join(', ');
    return { problem: `That schema doesn’t describe an organisation or its website.${types ? ` It’s about: ${types}.` : ''}` };
  }
  return { data, answers, codesAdded, leftOut: graph.summary() };
}

/** All the pasted nodes, joined up by @id, and a note of what has been read. */
class Graph {
  roots: Values[];
  everything: Values[] = [];
  readonly used = new Set<Values>();
  readonly notes: LeftOut[] = [];
  private byId = new Map<string, Values>();

  constructor(parsed: unknown[]) {
    const found = topLevel(parsed);
    visitObjects(found, (node) => {
      this.everything.push(node);
      const id = node['@id'];
      if (typeof id !== 'string' || Object.keys(node).every((key) => key.startsWith('@'))) return;
      const known = this.byId.get(id);
      if (known) this.merge(known, node, typesOf(known)[0] ?? 'Thing');
      else this.byId.set(id, node);
    });
    this.roots = [...new Set(found.map((node) => this.resolve(node) as Values))];
  }

  /** Follow a reference to the node that it means. */
  resolve(value: unknown): unknown {
    return isObject(value) && typeof value['@id'] === 'string' ? this.byId.get(value['@id']) ?? value : value;
  }

  /** Fill the gaps in one description of a thing from another. */
  merge(main: Values, extra: Values, path: string) {
    if (main === extra) return;
    this.used.add(extra);
    if (typeof extra['@id'] === 'string') this.byId.set(extra['@id'], main);
    main['@type'] = [...new Set([...typesOf(main), ...typesOf(extra)])];
    for (const [key, value] of Object.entries(extra)) {
      if (key.startsWith('@')) continue;
      if (listOf(main[key]).length === 0) main[key] = value;
      else if (key === 'sameAs') main[key] = [...new Set([...listOf(main[key]), ...listOf(value)])];
      else if (comparable(main[key]) !== comparable(value)) listOf(value).forEach((v) => this.leave(`${path}.${key}`, v));
    }
  }

  leave(path: string, value: unknown) {
    const thing = this.resolve(value);
    // Whatever stands on its own is reported on its own, if nothing else uses it.
    if (isObject(thing) && this.roots?.includes(thing)) return;
    this.notes.push({ path, value: describe(thing) });
  }

  summary(): LeftOut[] {
    const values = new Map<string, Set<string>>();
    const add = ({ path, value }: LeftOut) => values.set(path, (values.get(path) ?? new Set()).add(value));
    this.notes.forEach(add);
    for (const root of this.roots) {
      if (!this.used.has(root)) add({ path: typesOf(root)[0] ?? 'Thing', value: describe(root) });
    }
    return [...values].map(([path, found]) => ({ path, value: [...found].filter(Boolean).join(', ') }));
  }
}

const comparable = (value: unknown) => JSON.stringify(listOf(value)).toLowerCase().replaceAll('/"', '"');

/** A thing's name or address if it has one, otherwise the text inside it. */
function describe(value: unknown): string {
  if (!isObject(value)) return asText(value) ?? '';
  const label = [value.name, value.headline, value.url, value.value].map((v) => asText(listOf(v)[0])).find(Boolean);
  return label ?? (textIn(value).join(', ') || asText(value['@id']) || typesOf(value).join(', '));
}

function textIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(textIn);
  if (!isObject(value)) return [asText(value) ?? ''].filter(Boolean);
  return Object.entries(value).flatMap(([key, inner]) => (key.startsWith('@') ? [] : textIn(inner)));
}

/** One node being read. Properties nobody asks for are reported by finish(). */
class Thing {
  private asked = new Set<string>();
  constructor(readonly raw: Values, readonly path: string, readonly graph: Graph) {}

  is = (type: string) => typesOf(this.raw).includes(type);
  has = (key: string) => listOf(this.raw[key]).length > 0;
  leave = (key: string, value: unknown) => this.graph.leave(`${this.path}.${key}`, value);

  all(key: string): unknown[] {
    this.asked.add(key);
    return listOf(this.raw[key]).map((value) => this.graph.resolve(value));
  }

  /** Every value that converts. The rest are left out, as are any over the limit. */
  every<T>(key: string, convert: Convert<T>, limit = Infinity): T[] {
    const kept: T[] = [];
    for (const value of this.all(key)) {
      const converted = kept.length < limit ? convert(value) : undefined;
      if (converted === undefined) this.leave(key, value);
      else if (!kept.includes(converted)) kept.push(converted);
    }
    return kept;
  }

  one = (key: string, convert: Convert<string> = asText) => this.every(key, convert, 1)[0] ?? '';

  /** Read things described inside this one. Plain text stands for a thing's name. */
  things<T>(key: string, read: (thing: Thing) => T | undefined, limit = Infinity): T[] {
    return this.every(key, (value) => {
      const raw = isObject(value) ? value : { name: value };
      return this.graph.read(raw, `${this.path}.${key}`, read);
    }, limit);
  }

  /** Expected links back to other parts of the graph, which build.ts always makes. */
  links(key: string, ...targets: Array<Values | undefined>) {
    for (const value of this.all(key)) {
      // The website is often given as an address alone.
      if (asText(value) && targets.some((target) => siteOf(target) && siteOf(target) === siteOf({ url: value }))) continue;
      const isReference = isObject(value) && Object.keys(value).every((k) => k.startsWith('@'));
      if (!isReference && !targets.includes(value as Values)) this.leave(key, value);
    }
  }

  /** Ignore a property that only repeats something already read. */
  ignoreIf(key: string, repeated: string) {
    const said = (value: unknown) => (asUrl(value) ?? '').toLowerCase().replace(/\/$/, '');
    if (repeated && this.all(key).every((value) => said(value) === said(repeated))) return;
    this.all(key).forEach((value) => this.leave(key, value));
  }

  ignore = (...keys: string[]) => keys.forEach((key) => this.asked.add(key));

  finish() {
    for (const key of Object.keys(this.raw)) {
      if (!key.startsWith('@') && !this.asked.has(key)) this.all(key).forEach((value) => this.leave(key, value));
    }
  }
}

interface Graph {
  read<T>(raw: Values, path: string, read: (thing: Thing) => T | undefined): T | undefined;
}
/** Read a node to the end, or as if it had never been opened if it is no use. */
Graph.prototype.read = function <T>(this: Graph, raw: Values, path: string, read: (thing: Thing) => T | undefined) {
  const thing = new Thing(raw, path, this);
  const notesBefore = this.notes.length;
  const result = read(thing);
  if (result === undefined) {
    this.notes.length = notesBefore;
    return undefined;
  }
  this.used.add(raw);
  thing.finish();
  return result;
};

const sameName = (a: Values, b: Values) => {
  const [x, y] = [a, b].map((node) => asText(listOf(node.name)[0])?.toLowerCase());
  return x !== undefined && y !== undefined ? x === y : siteOf(a) !== undefined && siteOf(a) === siteOf(b);
};
const siteOf = (node: Values | undefined) => homepageUrl(asUrl(listOf(node?.url)[0]) ?? '')
  ?.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '').toLowerCase();

function readAnswers(graph: Graph): Partial<FormData> {
  const isOrg = (value: unknown): value is Values =>
    isObject(value) && typesOf(value).some((type) => orgTypes.has(type));
  const looksLikeOrg = (node: Values) =>
    !typesOf(node).some((type) => otherTypes.has(type) || type.endsWith('Page')) && businessClues.some((key) => key in node);
  const linked = (node: Values | undefined, ...keys: string[]) =>
    keys.flatMap((key) => listOf(node?.[key])).map((value) => graph.resolve(value)).filter(isOrg);

  let website = [...graph.roots, ...graph.everything].find((node) => typesOf(node).includes('WebSite'));
  const pages = graph.roots.filter((node) => typesOf(node).some((type) => type.endsWith('Page')));

  const richest = (nodes: Values[]) => [...nodes].sort((a, b) => Object.keys(b).length - Object.keys(a).length);
  const candidates = [...new Set([
    ...linked(website, 'publisher', 'copyrightHolder'),
    ...pages.flatMap((page) => linked(page, 'mainEntity', 'about')),
    ...richest(graph.roots.filter(isOrg)),
    ...richest(graph.roots.filter(looksLikeOrg)),
  ])];
  const org = candidates[0] ?? graph.everything.find(isOrg);
  // Two plugins often describe the same organisation, each knowing something the other doesn't.
  for (const other of candidates.slice(1)) {
    if (org && sameName(org, other)) graph.merge(org, other, typesOf(org)[0] ?? 'Organization');
  }

  if (org && org === website) website = splitWebsite(org);
  else if (org && website) moveDetails(website, org);
  if (org && !org.aggregateRating) {
    // Some sites describe their rating on its own, and point it back at themselves.
    const rating = graph.roots.find((node) => typesOf(node).includes('AggregateRating')
      && listOf(node.itemReviewed).map((item) => graph.resolve(item)).some((item) => item === org || (isObject(item) && sameName(item, org))));
    if (rating) org.aggregateRating = rating;
  }

  const home = siteOf(website) ?? siteOf(org);
  const page = pages.find((node) => !home || !siteOf(node) || siteOf(node) === home);

  const data: Partial<FormData> = {};
  const answer: Answer = (answers, path) => {
    for (const [key, value] of Object.entries(answers)) {
      const known = data[key as keyof FormData];
      if (isEmpty(value)) continue;
      if (isEmpty(known)) Object.assign(data, { [key]: value });
      else if (withoutIds(known) !== withoutIds(value)) graph.leave(path, JSON.parse(withoutIds(value)));
    }
  };
  if (org) graph.read(org, 'Organization', (t) => (answer(readOrganization(t, data, answer, website), t.path), true));
  if (website) graph.read(website, 'WebSite', (t) => (answer(readWebsite(t, org), 'WebSite.inLanguage'), true));
  if (page) graph.read(page, 'WebPage', (t) => (answer(readPage(t, org, website, data), 'WebPage.inLanguage'), true));
  // The website's own address is the best guide to the homepage's.
  const siteUrl = [website, org, page].map((node) => asUrl(listOf(node?.url)[0])).find((url) => url && homepageUrl(url));
  if (siteUrl) data.siteUrl = siteUrl;
  if (org?.url && (!siteUrl || siteOf(org) !== siteOf({ url: siteUrl }))) graph.leave('Organization.url', org.url);
  if (website?.url && !siteUrl) graph.leave('WebSite.url', website.url);
  return data;
}

/** Some sites give the website and the organisation one @id, which makes them one node. */
function splitWebsite(both: Values): Values {
  const website: Values = { '@type': ['WebSite'], name: both.name, url: both.url };
  for (const key of ['inLanguage', 'potentialAction', 'copyrightYear', 'copyrightHolder', 'usageInfo', 'publisher']) {
    if (key in both) website[key] = both[key];
    delete both[key];
  }
  both['@type'] = typesOf(both).filter((type) => type !== 'WebSite');
  return website;
}

/** Contact details and profiles given for the website are the organisation's. */
function moveDetails(website: Values, org: Values) {
  for (const key of ['sameAs', 'logo', 'address', 'telephone', 'email']) {
    if (!(key in website)) continue;
    const [here, there] = [listOf(website[key]), listOf(org[key])];
    if (key === 'sameAs') org[key] = [...new Set([...there, ...here])];
    else if (there.length === 0) org[key] = website[key];
    else if (comparable(here) !== comparable(there)) continue;
    delete website[key];
  }
}

type Answer = (answers: Partial<FormData>, path: string) => void;
const withoutIds = (value: unknown) => JSON.stringify(value, (key, inner) => (key === 'id' ? undefined : inner));

type Image = { url: string; width: string; height: string; caption: string };

function readImage(t: Thing): Image | undefined {
  // Plain text here is an address, not a name.
  const url = t.one('url', asUrl) || t.one('contentUrl', asUrl) || t.one('name', (v) => (typesOf(t.raw).length ? undefined : asText(v)));
  if (!url) return undefined;
  if (t.has('contentUrl') && asUrl(t.all('contentUrl')[0]) !== url) t.leave('contentUrl', t.raw.contentUrl);
  t.ignore('inLanguage');
  return { url, width: t.one('width', asQuantity), height: t.one('height', asQuantity), caption: t.one('caption') };
}

function readWebsite(t: Thing, org?: Values): Partial<FormData> {
  t.ignore('url');
  t.links('publisher', org);
  t.links('copyrightHolder', org);
  return {
    siteName: t.one('name'),
    siteAlternateNames: t.every('alternateName', asText),
    language: t.one('inLanguage', asLanguage),
    copyrightYear: t.one('copyrightYear'),
    termsUrl: t.one('usageInfo', asUrl),
    searchUrl: readSearch(t),
  };
}

function readSearch(t: Thing): string {
  const [searchUrl = ''] = t.things('potentialAction', (action) => {
    if (!action.is('SearchAction')) return undefined;
    const template = action.one('target', (v) => asText(v) ?? (isObject(v) ? asText(listOf(v.urlTemplate)[0]) : undefined));
    const input = action.all('query-input')[0];
    const name = (isObject(input) ? asText(input.valueName) : /name=(\S+)/.exec(asText(input) ?? '')?.[1]) ?? 'search_term_string';
    const url = template.replace(`{${name}}`, '{search_term_string}');
    // Sometimes written where query-input should be.
    action.ignoreIf('query', `required name=${name}`);
    return url.includes('{search_term_string}') ? url : undefined;
  }, 1);
  return searchUrl;
}

function readPage(t: Thing, org?: Values, website?: Values, data?: Partial<FormData>): Partial<FormData> {
  t.ignore('url');
  t.links('isPartOf', website, org);
  t.links('about', org);
  t.links('mainEntity', org);
  t.links('publisher', org);
  t.ignoreIf('mainEntityOfPage', asUrl(listOf(t.raw.url)[0]) ?? data?.siteUrl ?? asUrl(listOf(website?.url)[0]) ?? '');
  const pageTitle = t.one('name') || t.one('headline');
  t.ignoreIf('headline', pageTitle);
  const image = t.things('primaryImageOfPage', readImage, 1)[0] ?? t.things('image', readImage, 1)[0];
  for (const key of ['image', 'thumbnailUrl']) {
    // Usually the same picture again.
    for (const value of t.all(key)) if (asUrl(value) !== image?.url) t.leave(key, value);
  }
  return {
    pageTitle,
    // Belongs to the website here, so it only fills a gap.
    copyrightYear: data?.copyrightYear ? '' : t.one('copyrightYear'),
    pageDescription: t.one('description'),
    language: t.one('inLanguage', asLanguage),
    pageImage: image?.url,
    pageImageWidth: image?.width,
    pageImageHeight: image?.height,
    pageImageCaption: image?.caption,
    datePublished: t.one('datePublished', asDate),
    dateModified: t.one('dateModified', asDate),
    significantLinks: t.every('significantLink', asUrl),
  };
}

const readLinkedOrg = (t: Thing) => {
  const name = t.one('name');
  const url = t.one('url', asUrl);
  if (!name) return undefined;
  t.ignoreIf('legalName', name);
  t.ignoreIf('sameAs', url);
  return { id: newId(), name, url };
};

function readOrganization(t: Thing, data: Partial<FormData>, answer: Answer, website?: Values): Partial<FormData> {
  t.ignore('url', 'mainEntityOfPage');
  const orgType = readType(t);
  const local = options.isLocalBusiness(orgType);
  const name = t.one('name');

  const [logo] = t.things('logo', readImage, 1);
  if (logo?.caption && logo.caption !== name) t.leave('logo.caption', logo.caption);
  const images = t.things('image', readImage).filter((image) => image.url !== logo?.url);
  for (const image of images) {
    for (const key of ['width', 'height', 'caption'] as const) if (image[key]) t.leave(`image.${key}`, image[key]);
  }

  const [address, ...otherAddresses] = t.things('address', (place) => {
    const found = readAddress(place);
    return found && { ...found, name: place.one('name') };
  });
  if (address) {
    const { name: addressName, ...main } = address;
    if (addressName && addressName !== name) t.leave('address.name', addressName);
    answer(main, 'Organization.address');
  }
  answer(readPremises(t), 'Organization');
  readLocations(t, name, data, answer, otherAddresses);

  const [size] = t.things('numberOfEmployees', readRange, 1);
  const [parent] = t.things('parentOrganization', readLinkedOrg, 1);
  const [rating] = t.things('aggregateRating', readRating, 1);
  const duns = t.one('duns');
  const leiCode = t.one('leiCode');
  const gln = t.one('globalLocationNumber');
  // build.ts adds these itself.
  const derived = [`0060:${duns.replaceAll('-', '')}`, `0199:${leiCode}`, `0088:${gln}`];

  return {
    searchUrl: website?.potentialAction ? '' : readSearch(t),
    orgType,
    orgName: name,
    legalName: t.one('legalName'),
    orgAlternateNames: t.every('alternateName', asText),
    slogan: t.one('slogan'),
    description: t.one('description'),
    disambiguatingDescription: t.one('disambiguatingDescription'),
    logo: logo?.url,
    logoWidth: logo?.width,
    logoHeight: logo?.height,
    images: images.map((image) => image.url),

    foundingDate: t.one('foundingDate', asDate),
    foundingLocation: t.one('foundingLocation', asPlace),
    people: readPeople(t),
    ...size,
    parentName: parent?.name,
    parentUrl: parent?.url,
    subOrganizations: t.things('subOrganization', readLinkedOrg),
    brands: t.things('brand', (brand) => {
      const org = readLinkedOrg(brand);
      return org && { ...org, logo: brand.one('logo', asUrl) };
    }),

    telephone: t.one('telephone'),
    email: t.one('email', asEmail),
    faxNumber: t.one('faxNumber'),
    contactPoints: t.things('contactPoint', readContact),
    // Only asked of, and published for, places that customers visit.
    ...(local && {
      priceRange: t.one('priceRange'),
      currenciesAccepted: t.one('currenciesAccepted'),
      paymentAccepted: t.every('paymentAccepted', asName).flatMap((methods) => methods.split(/\s*,\s*/)).filter(Boolean),
    }),
    areasServed: t.things('areaServed', (area) => {
      const place = area.one('name');
      if (!place) return undefined;
      const areaType = options.areaTypes.map((o) => o.value).find((type) => type !== 'Place' && area.is(type))
        ?? (area.is('State') ? 'AdministrativeArea' : asAddressCountry(place) ? 'Country' : 'Place');
      return { id: newId(), areaType, name: place };
    }),

    topics: t.things('knowsAbout', (topic) => {
      const subject = topic.one('name');
      const article = /^https?:\/\/[a-z-]+\.wikipedia\.org\/wiki\/([^?#]+)$/.exec(subject)?.[1];
      if (article) return { id: newId(), name: decodeUri(article).replaceAll('_', ' '), url: subject };
      return subject ? { id: newId(), name: subject, url: topic.one('sameAs', asUrl) || topic.one('url', asUrl) } : undefined;
    }),
    knowsLanguage: t.every('knowsLanguage', asLanguage),
    offerings: readOfferings(t, name),

    awards: t.every('award', asText),
    certifications: t.things('hasCertification', (certification) => {
      const title = certification.one('name');
      return title ? {
        id: newId(), name: title, issuedBy: certification.one('issuedBy', asName),
        number: certification.one('certificationIdentification'), url: certification.one('url', asUrl),
      } : undefined;
    }),
    memberOf: t.things('memberOf', readLinkedOrg),
    ...rating,

    publishingPrinciples: t.one('publishingPrinciples', asUrl),
    ethicsPolicy: t.one('ethicsPolicy', asUrl),
    diversityPolicy: t.one('diversityPolicy', asUrl),
    correctionsPolicy: t.one('correctionsPolicy', asUrl),
    actionableFeedbackPolicy: t.one('actionableFeedbackPolicy', asUrl),
    ownershipFundingInfo: t.one('ownershipFundingInfo', asUrl),
    unnamedSourcesPolicy: t.one('unnamedSourcesPolicy', asUrl),
    ...(orgType === 'NewsMediaOrganization' && {
      masthead: t.one('masthead', asUrl),
      missionCoverage: t.one('missionCoveragePrioritiesPolicy', asUrl),
      verificationPolicy: t.one('verificationFactCheckingPolicy', asUrl),
    }),

    companyNumbers: t.things('identifier', (entry) => {
      const value = entry.one('value');
      const register = entry.one('name') || entry.one('propertyID');
      return value && register ? { id: newId(), name: register, value, url: entry.one('url', asUrl) } : undefined;
    }),
    vatID: t.one('vatID'),
    taxID: t.one('taxID'),
    duns,
    leiCode,
    gln,
    iso6523Codes: t.every('iso6523Code', asText).filter((code) => !derived.includes(code)),
    naics: t.one('naics'),
    isicV4: t.one('isicV4'),
    ...(orgType === 'Corporation' && { tickerSymbol: t.one('tickerSymbol') }),
    nonprofitStatus: t.one('nonprofitStatus', asMember(nonprofitStatuses)),

    ...t.things('hasMerchantReturnPolicy', readReturns, 1)[0],
    shipping: t.things('hasShippingService', readShipping),
    ...t.things('hasMemberProgram', readLoyalty, 1)[0],

    ...sortProfiles(t.every('sameAs', asUrl)),
  };
}

const decodeUri = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** The most specific type on offer. Broader ones listed beside it say nothing more. */
function readType(t: Thing): string {
  const broad = ['LocalBusiness', 'Organization'];
  const types = typesOf(t.raw);
  const known = types.filter((type) => orgTypes.has(type));
  const looksLocal = ['priceRange', 'paymentAccepted', 'currenciesAccepted', 'openingHours', 'openingHoursSpecification'].some(t.has);
  const chosen = known.find((type) => !broad.includes(type)) ?? broad.find((type) => known.includes(type))
    ?? (looksLocal ? 'LocalBusiness' : 'Organization');
  for (const type of types) {
    if (![chosen, ...broad, 'Place', 'Person', 'Thing', 'Brand'].includes(type)) t.leave('@type', type);
  }
  return chosen;
}

function readAddress(t: Thing) {
  const address = {
    street: t.every('streetAddress', asText).join(', '),
    locality: t.one('addressLocality', asName),
    region: t.one('addressRegion', asName),
    postalCode: t.one('postalCode'),
    country: t.one('addressCountry', asAddressCountry),
  };
  return Object.values(address).some(Boolean) ? address : undefined;
}

/** Details that a local business has itself, and any other organization has through a place. */
function readPremises(t: Thing): Partial<FormData> {
  const [position] = t.things('geo', (geo) => {
    const [latitude, longitude] = [geo.one('latitude'), geo.one('longitude')];
    return latitude && longitude ? { latitude, longitude } : undefined;
  }, 1);
  const timed = t.things('openingHoursSpecification', readHours);
  const lines = t.every('openingHours', asHoursLine).flat()
    .map((hours): HoursRow => ({ id: newId(), closed: false, validFrom: '', validThrough: '', ...hours }));
  return {
    ...position,
    mapUrl: t.one('hasMap', asUrl),
    openingHours: groupDays(timed.length > 0 ? timed : lines),
    amenities: t.things('amenityFeature', (feature) => {
      const value = feature.all('value')[0];
      return value === false || value === 'False' ? undefined : feature.one('name') || undefined;
    }),
  };
}

function readHours(t: Thing): HoursRow | undefined {
  const days = t.every('dayOfWeek', asDay);
  const opens = t.one('opens', asTime);
  const closes = t.one('closes', asTime);
  const validFrom = t.one('validFrom', asDate);
  if ((days.length === 0 && !validFrom) || !opens || !closes) return undefined;
  const closed = opens === '00:00' && closes === '00:00';
  return {
    id: newId(), days, closed, opens: closed ? '' : opens, closes: closed ? '' : closes,
    validFrom, validThrough: t.one('validThrough', asDate),
  };
}

/** Many plugins write one entry a day. Days with the same hours read better together. */
function groupDays(rows: HoursRow[]): HoursRow[] {
  const groups = new Map<string, HoursRow>();
  for (const row of rows) {
    const key = [row.opens, row.closes, row.closed, row.validFrom, row.validThrough].join('|');
    const group = groups.get(key);
    if (group) group.days = options.days.map((d) => d.value).filter((d) => group.days.includes(d) || row.days.includes(d));
    else groups.set(key, { ...row });
  }
  return [...groups.values()];
}

const blankSite = { name: '', telephone: '', url: '', street: '', locality: '', region: '', postalCode: '', country: '' };
const readSite = (t: Thing) => {
  const [address] = t.things('address', readAddress, 1);
  return { ...blankSite, id: newId(), name: t.one('name'), telephone: t.one('telephone'), url: t.one('url', asUrl), ...address };
};

function readLocations(
  t: Thing, orgName: string, data: Partial<FormData>, answer: Answer, otherAddresses: Array<Partial<LocationRow>>,
) {
  const mainAddress = () => JSON.stringify([data.street, data.locality, data.region, data.postalCode, data.country].map((v) => v ?? ''));
  let mainFound = false;
  const sites = t.things('location', (place) => {
    const name = place.one('name');
    const [address] = place.things('address', readAddress, 1);
    const hasAddress = Boolean(data.street || data.locality || data.postalCode);
    const ownName = !name || name === orgName;
    const isMain = !mainFound
      && (premisesKeys.some(place.has) || (ownName && (!hasAddress || address !== undefined)))
      && (!address || !hasAddress || JSON.stringify(Object.values(address)) === mainAddress());
    if (isMain) {
      mainFound = true;
      answer({ ...address }, 'Organization.location.address');
      answer(readPremises(place), 'Organization.location');
      if (!ownName) place.leave('name', name);
      return 'main' as const;
    }
    return readSite(place);
  });
  // Branches are also written as departments, or as businesses that name this one as their parent.
  const branch = (site: Thing) => {
    site.links('parentOrganization', t.raw);
    site.links('branchOf', t.raw);
    return site.has('address') ? readSite(site) : undefined;
  };
  const branches = t.things('department', branch);
  for (const node of t.graph.roots) {
    if (t.graph.used.has(node) || node === t.raw) continue;
    const isBranch = ['parentOrganization', 'branchOf'].some((key) => listOf(node[key]).some((v) => t.graph.resolve(v) === t.raw));
    const site = isBranch && t.graph.read(node, typesOf(node)[0], branch);
    if (site) branches.push(site);
  }
  const known = sites.filter((site) => site !== 'main');
  const extra = [...otherAddresses.map((a) => ({ ...blankSite, ...a, id: newId() })), ...branches];
  const isKnown = (site: LocationRow) => known.some((k) => withoutIds(k) === withoutIds(site));
  answer({ locations: [...known, ...extra.filter((site) => !isKnown(site))] }, 'Organization.location');
}

function readRange(t: Thing): Partial<FormData> | undefined {
  // Plain text arrives as a name: "25", or "10-25".
  const text = t.one('name');
  const [, from = '', to = ''] = /^(\d+)\s*(?:-|–|to)\s*(\d+)$/.exec(text) ?? [];
  const employees = t.one('value') || (from ? '' : text);
  const range = { employees, employeesMin: from || t.one('minValue'), employeesMax: to || t.one('maxValue') };
  return Object.values(range).some(Boolean) ? range : undefined;
}

function readRating(t: Thing): Partial<FormData> | undefined {
  const ratingValue = t.one('ratingValue');
  const ratingCount = t.one('reviewCount') || t.one('ratingCount');
  if (toNumber(ratingValue) === undefined || toNumber(ratingCount) === undefined) return undefined;
  if (['1', '0'].includes(asText(t.raw.worstRating) ?? '')) t.ignore('worstRating');
  t.ignore('itemReviewed');
  return { ratingValue, ratingCount, ratingBest: t.one('bestRating') };
}

function readContact(t: Thing) {
  const contact = {
    id: newId(),
    contactType: t.one('contactType'),
    telephone: t.one('telephone'),
    email: t.one('email', asEmail),
    url: t.one('url', asUrl),
    areaServed: t.every('areaServed', asCountry),
    availableLanguage: t.every('availableLanguage', asLanguage),
    contactOption: t.every('contactOption', asMember(options.contactOptions)),
  };
  if (!contact.telephone && !contact.email && !contact.url) return undefined;
  const [hours] = t.things('hoursAvailable', (spec) => {
    const row = readHours(spec);
    if (!row || row.closed || row.days.length === 0 || row.validFrom) return undefined;
    return { days: row.days, opens: row.opens, closes: row.closes };
  }, 1);
  return { ...contact, ...(hours ?? { days: [], opens: '', closes: '' }) };
}

function readPeople(t: Thing): PersonRow[] {
  const { graph } = t;
  const people = new Map<unknown, PersonRow>();
  const nodes = new Map<PersonRow, Values>();
  const add = (role?: string) => (person: Thing): PersonRow | undefined => {
    if (typesOf(person.raw).some((type) => orgTypes.has(type))) return undefined;
    const parts = person.has('name') ? [person.one('name')] : [person.one('givenName'), person.one('familyName')];
    const name = parts.filter(Boolean).join(' ');
    if (!name) return undefined;
    // People can share a name, but not an @id.
    const key = person.raw['@id'] ?? name.toLowerCase();
    const row = people.get(key) ?? {
      id: newId(), name, roles: [], jobTitle: '', description: '', url: '', image: '', sameAs: [],
    };
    const worksHere = person.all('worksFor').includes(t.raw);
    person.links('worksFor', t.raw);
    const roles = [...row.roles, role, worksHere ? 'employee' : undefined];
    Object.assign(row, {
      roles: options.personRoles.map((o) => o.value).filter((value) => roles.includes(value)),
      jobTitle: person.one('jobTitle', asName) || row.jobTitle,
      description: person.one('description') || row.description,
      url: person.one('url', asUrl) || row.url,
      image: person.one('image', asUrl) || row.image,
      sameAs: [...new Set([...row.sameAs, ...person.every('sameAs', asUrl)])],
    });
    people.set(key, row);
    nodes.set(row, person.raw);
    return row;
  };
  for (const role of ['founder', 'employee', 'member']) t.things(role, add(role));
  for (const node of graph.roots) {
    if (graph.used.has(node) || !typesOf(node).includes('Person')) continue;
    const worksHere = listOf(node.worksFor).some((employer) => graph.resolve(employer) === t.raw);
    // This app also writes people whose connection has not been chosen yet.
    if (worksHere || /#person-/.test(String(node['@id']))) graph.read(node, 'Person', add());
  }
  const position = (row: PersonRow) => (graph.roots.indexOf(nodes.get(row)!) + 1) || Infinity;
  return [...people.values()].sort((a, b) => (position(a) === position(b) ? 0 : position(a) - position(b)));
}

function readOfferings(t: Thing, orgName: string): OfferingRow[] {
  const read = (depth: number) => (item: Thing): OfferingRow[] | undefined => {
    if (depth > 5) return undefined;
    for (const [wrapper, key] of [['Offer', 'itemOffered'], ['ListItem', 'item']]) {
      if (!item.is(wrapper)) continue;
      item.ignore('position');
      return item.things(key, read(depth + 1), 1)[0];
    }
    const isRange = item.is('OfferCatalog');
    if (!isRange && typesOf(item.raw).length > 0 && !typesOf(item.raw).some((type) => type.endsWith('Service'))) return undefined;
    const name = item.one('name') || item.one('serviceType');
    if (!name) return undefined;
    item.links('provider', t.raw);
    const row = {
      id: newId(), kind: isRange ? 'OfferCatalog' : 'Service', name,
      description: item.one('description'), url: item.one('url', asUrl),
    };
    return [row, ...item.things('itemListElement', read(depth + 1)).flat()];
  };
  const catalogs = t.things('hasOfferCatalog', (catalog) => {
    const rows = catalog.things('itemListElement', read(0)).flat();
    if (rows.length === 0) return undefined;
    // build.ts names the catalogue itself.
    const name = catalog.one('name');
    if (name && name !== `What ${orgName} offers` && name !== 'What we offer') catalog.leave('name', name);
    return rows;
  }).flat();
  const offers = t.things('makesOffer', read(0)).flat();
  const services = t.graph.roots
    .filter((node) => typesOf(node).includes('Service') && !t.graph.used.has(node)
      && listOf(node.provider).some((provider) => t.graph.resolve(provider) === t.raw))
    .flatMap((node) => t.graph.read(node, 'Service', read(0)) ?? []);
  return [...catalogs, ...offers, ...services];
}

function readMoney(t: Thing) {
  const amount = t.one('value') || (typesOf(t.raw).length === 0 ? t.one('name') : '');
  return amount ? { amount, currency: t.one('currency') } : undefined;
}

function readReturns(t: Thing): Partial<FormData> | undefined {
  const returnCategory = t.one('returnPolicyCategory', asMember(options.returnCategories));
  const returnLink = t.one('merchantReturnLink', asUrl);
  if (!returnCategory && !returnLink) return undefined;
  const policy = { returnCategory, returnLink, returnCountries: t.every('applicableCountry', asCountry) };
  // The rest is only published where it makes sense, so is only read where it does.
  if (!returnCategory || returnCategory === 'MerchantReturnNotPermitted') return policy;
  const returnFees = t.one('returnFees', asMember(options.returnFees));
  const [fee] = returnFees === 'ReturnShippingFees' ? t.things('returnShippingFeesAmount', readMoney, 1) : [];
  return {
    ...policy,
    returnFees,
    returnDays: returnCategory === 'MerchantReturnFiniteReturnWindow' ? t.one('merchantReturnDays') : '',
    returnMethods: t.every('returnMethod', asMember(options.returnMethods)),
    refundTypes: t.every('refundType', asMember(options.refundTypes)),
    returnFeeAmount: fee?.amount,
    returnFeeCurrency: fee?.currency,
    returnDestination: t.one('returnPolicyCountry', asCountry),
  };
}

function readDays(t: Thing): { min: string; max: string } | undefined {
  if (t.has('duration')) return t.things('duration', readDays, 1)[0];
  const unit = t.one('unitCode') || t.one('unitText');
  if (unit && !/^d(ays?)?$/i.test(unit)) return undefined;
  const value = t.one('value');
  const range = { min: t.one('minValue') || value, max: t.one('maxValue') || value };
  return range.min || range.max ? range : undefined;
}

function readShipping(t: Thing): ShippingRow | undefined {
  const name = t.one('name');
  if (!name) return undefined;
  const conditions = t.things('shippingConditions', (c) => ({
    countries: [...new Set(c.things('shippingDestination', (region) => region.every('addressCountry', asCountry)).flat())],
    transit: c.things('transitTime', readDays, 1)[0],
    rate: c.things('shippingRate', readMoney, 1)[0],
    order: c.things('orderValue', (range) => ({
      min: range.one('minValue'), max: range.one('maxValue'), currency: range.one('currency'),
    }), 1)[0],
  }));
  // Free delivery over an amount is written as two sets of conditions.
  const free = conditions.length > 1
    ? conditions.find((c) => toNumber(c.rate?.amount ?? '') === 0 && (toNumber(c.order?.min ?? '') ?? 0) > 0)
    : undefined;
  const [main, ...others] = conditions.filter((c) => c !== free);
  if (others.length > 0) t.leave('shippingConditions', `${others.length} more set${others.length > 1 ? 's' : ''} of conditions`);
  if (main?.order && !free) t.leave('shippingConditions.orderValue', [main.order.min, main.order.max].filter(Boolean).join(' to '));
  const [handling] = t.things('handlingTime', readDays, 1);
  return {
    id: newId(), name, description: t.one('description'),
    countries: main?.countries ?? [],
    rate: main?.rate?.amount ?? '',
    currency: main?.rate?.currency || free?.order?.currency || free?.rate?.currency || '',
    freeOver: free?.order?.min ?? '',
    handlingMin: handling?.min ?? '', handlingMax: handling?.max ?? '',
    transitMin: main?.transit?.min ?? '', transitMax: main?.transit?.max ?? '',
  };
}

function readLoyalty(t: Thing): Partial<FormData> | undefined {
  const loyaltyName = t.one('name');
  if (!loyaltyName) return undefined;
  return {
    loyaltyName,
    loyaltyDescription: t.one('description'),
    loyaltyUrl: t.one('url', asUrl),
    loyaltyTiers: t.things('hasTiers', (tier) => {
      const name = tier.one('name');
      const benefits = tier.every('hasTierBenefit', asMember(options.tierBenefits));
      if (!name || benefits.length === 0) return undefined;
      return {
        id: newId(), name, benefits,
        requirement: tier.one('hasTierRequirement'),
        points: benefits.includes('TierBenefitLoyaltyPoints') ? tier.one('membershipPointsEarned', asQuantity) : '',
        url: tier.one('url', asUrl),
      };
    }),
  };
}

const profileSites: Array<[keyof FormData, RegExp]> = [
  ['wikipedia', /(^|\.)wikipedia\.org\//], ['wikidata', /(^|\.)wikidata\.org\//],
  ['crunchbase', /(^|\.)crunchbase\.com\//], ['linkedin', /(^|\.)linkedin\.com\//],
  ['googleBusiness', /^(maps\.google\.|maps\.app\.goo\.gl\/|g\.page\/|g\.co\/|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps)/],
  ['facebook', /(^|\.)(facebook|fb)\.com\//], ['instagram', /(^|\.)instagram\.com\//],
  ['x', /^(www\.|mobile\.)?(x|twitter)\.com\//], ['youtube', /(^|\.)(youtube\.com|youtu\.be)\//],
  ['tiktok', /(^|\.)tiktok\.com\//], ['pinterest', /(^|\.)pinterest\.[a-z.]+\//], ['github', /^(www\.)?github\.com\//],
];

/** Give each profile to the question that asks for it, and the rest to the last one. */
function sortProfiles(urls: string[]): Partial<FormData> {
  const sorted: Record<string, string> = {};
  const otherProfiles: string[] = [];
  for (const url of urls) {
    const address = `${url.replace(/^(https?:)?\/\//i, '').toLowerCase()}/`;
    // Only the host may match, not an address that mentions another site further along.
    const site = profileSites.find(([name, pattern]) => !sorted[name] && pattern.test(address) && address.search(pattern) < address.indexOf('/'));
    if (site) sorted[site[0]] = url;
    else otherProfiles.push(url);
  }
  return { ...sorted, otherProfiles };
}
