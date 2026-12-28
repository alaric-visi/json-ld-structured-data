import type { FormData, Row } from './model';
import * as options from './options';
import type { Option, OptionGroup } from './options';
import type { Format } from './validate';

/** Names of the properties of T whose value is a V. */
type KeysOf<T, V> = { [K in keyof T]: T[K] extends V ? K : never }[keyof T] & string;

type Common = {
  label: string;
  hint?: string;
  /** The schema.org property this answer feeds, shown beside the question. */
  property?: string;
  /** Ask only when this holds for all the answers, or for the entry the question is in. */
  when?: (data: FormData, entry: any) => boolean;
  /** Take half the row on wide screens. */
  half?: boolean;
};

export type TextField<T> = Common & {
  kind: 'text';
  name: KeysOf<T, string>;
  format?: Format;
  placeholder?: string;
  suggestions?: string[];
  multiline?: boolean;
  time?: boolean;
};

export type SelectField<T> = Common & {
  kind: 'select';
  name: KeysOf<T, string>;
  options: Array<Option | OptionGroup>;
  /** Label for the unanswered state. Omit when the question always has an answer. */
  empty?: string;
};

export type ToggleField<T> = Common & { kind: 'toggle'; name: KeysOf<T, boolean> };

export type ChoicesField<T> = Common & {
  kind: 'choices';
  name: KeysOf<T, string[]>;
  options: Option[];
};

export type ListField<T> = Common & {
  kind: 'list';
  name: KeysOf<T, string[]>;
  format?: Format;
  placeholder?: string;
  suggestions?: string[];
  /** Restrict entries to these, picked from a menu. */
  options?: Option[];
};

export type RowsField<T> = Common & {
  kind: 'rows';
  name: string & keyof T;
  /** What one entry is called, as in "Add a person". */
  noun: string;
  blank: Row;
  /** Answers without which the entry cannot be published. */
  needs: string[];
  fields: Field<any>[];
};

export type Field<T> =
  | TextField<T>
  | SelectField<T>
  | ToggleField<T>
  | ChoicesField<T>
  | ListField<T>
  | RowsField<T>;

export type Group = {
  title: string;
  intro?: string;
  /** Start folded away: useful, but few people will have the answers. */
  extra?: boolean;
  when?: (data: FormData) => boolean;
  fields: Field<FormData>[];
};

export type Section = { id: string; title: string; intro: string; groups: Group[] };

/** Tie a repeatable question's sub-questions to the type of its entries. */
function rows<R extends Row>(
  name: KeysOf<FormData, R[]>,
  config: Common & {
    noun: string;
    blank: Omit<R, 'id'>;
    needs: Array<keyof R & string>;
    fields: Field<R>[];
  },
): RowsField<FormData> {
  return { kind: 'rows', name, ...config, blank: { id: '', ...config.blank } as Row };
}

type RowOf<K extends keyof FormData> = FormData[K] extends Array<infer R extends Row> ? R : never;

const isOpenDay = (_: FormData, entry: RowOf<'openingHours'>) => !entry.closed;
const earnsPoints = (_: FormData, entry: RowOf<'loyaltyTiers'>) =>
  entry.benefits.includes('TierBenefitLoyaltyPoints');
const isLocal = (data: FormData) => options.isLocalBusiness(data.orgType);
const isNews = (data: FormData) => data.orgType === 'NewsMediaOrganization';

export const sections: Section[] = [
  {
    id: 'homepage',
    title: 'Homepage',
    intro: 'The website and the page this schema will sit on.',
    groups: [
      {
        title: 'Your website',
        fields: [
          { kind: 'text', name: 'siteUrl', label: 'What is your homepage address?', property: 'url', format: 'url', placeholder: 'https://www.example.com/', hint: 'Use the version visitors end up on, with or without www.' },
          { kind: 'text', name: 'siteName', label: 'What is your website called?', property: 'WebSite.name', hint: 'The short name people know you by. Google can show it above your search results.' },
          { kind: 'list', name: 'siteAlternateNames', label: 'Does the website go by any other names?', property: 'WebSite.alternateName', hint: 'Such as an acronym. Put your preferred one first, and your bare domain last as a fallback.' },
          { kind: 'text', name: 'language', label: 'What language is the homepage in?', property: 'inLanguage', format: 'language', placeholder: 'en-GB', suggestions: options.languageTags, half: true },
        ],
      },
      {
        title: 'This page',
        fields: [
          { kind: 'text', name: 'pageTitle', label: 'What is the homepage’s title?', property: 'WebPage.name', hint: 'Match the page’s title tag.' },
          { kind: 'text', name: 'pageDescription', label: 'How would you describe the page?', property: 'WebPage.description', multiline: true, hint: 'Your meta description works well here.' },
          { kind: 'text', name: 'pageImage', label: 'What is the main image on the page?', property: 'primaryImageOfPage', format: 'url', placeholder: 'https://www.example.com/images/home.jpg' },
          { kind: 'text', name: 'pageImageWidth', label: 'Image width', property: 'width', format: 'integer', placeholder: 'Pixels', half: true, when: (d) => d.pageImage !== '' },
          { kind: 'text', name: 'pageImageHeight', label: 'Image height', property: 'height', format: 'integer', placeholder: 'Pixels', half: true, when: (d) => d.pageImage !== '' },
          { kind: 'text', name: 'pageImageCaption', label: 'What does the image show?', property: 'caption', when: (d) => d.pageImage !== '' },
        ],
      },
      {
        title: 'More about the site',
        extra: true,
        fields: [
          { kind: 'text', name: 'datePublished', label: 'When was the page first published?', property: 'datePublished', format: 'date', placeholder: '2015-03-28', half: true },
          { kind: 'text', name: 'dateModified', label: 'When was it last updated?', property: 'dateModified', format: 'date', placeholder: '2026-01-15', half: true },
          { kind: 'list', name: 'significantLinks', label: 'Which pages matter most?', property: 'significantLink', format: 'url', placeholder: '/services', hint: 'Main sections linked from the homepage. Paths are fine.' },
          { kind: 'text', name: 'searchUrl', label: 'Does the site have its own search?', property: 'potentialAction', format: 'searchUrl', placeholder: 'https://www.example.com/?s={search_term_string}', hint: 'Google retired its sitelinks search box in 2024, but the markup still describes your search to others.' },
          { kind: 'text', name: 'copyrightYear', label: 'What copyright year do you show?', property: 'copyrightYear', format: 'integer', half: true },
          { kind: 'text', name: 'termsUrl', label: 'Where are your website terms?', property: 'usageInfo', format: 'url', placeholder: '/terms', half: true },
        ],
      },
    ],
  },
  {
    id: 'organisation',
    title: 'Organisation',
    intro: 'Who runs the website, and how to recognise them.',
    groups: [
      {
        title: 'Name and type',
        fields: [
          { kind: 'select', name: 'orgType', label: 'What kind of organisation is it?', property: '@type', options: options.organizationTypes, hint: 'Pick the closest match. Local business types suit places customers visit or that serve a local area, and unlock a few extra questions.' },
          { kind: 'text', name: 'orgName', label: 'What is the organisation called?', property: 'name', hint: 'The everyday name. Use the same one as your website if you can.' },
          { kind: 'text', name: 'legalName', label: 'What is its registered legal name?', property: 'legalName', placeholder: 'Example Trading Ltd', hint: 'Only needed if it differs from the name above.' },
          { kind: 'list', name: 'orgAlternateNames', label: 'Is it known by any other names?', property: 'alternateName', hint: 'Acronyms, trading names or former names.' },
        ],
      },
      {
        title: 'Description',
        fields: [
          { kind: 'text', name: 'description', label: 'What does the organisation do?', property: 'description', multiline: true, hint: 'Two or three factual sentences: what you do, who for and where.' },
          { kind: 'text', name: 'slogan', label: 'Do you have a slogan or strapline?', property: 'slogan' },
          { kind: 'text', name: 'disambiguatingDescription', label: 'Could you be confused with anyone else?', property: 'disambiguatingDescription', hint: 'One line that tells you apart, such as “Bristol bakery, not the software company”.' },
        ],
      },
      {
        title: 'Logo and images',
        fields: [
          { kind: 'text', name: 'logo', label: 'Where is your logo?', property: 'logo', format: 'url', placeholder: '/images/logo.png', hint: 'At least 112 × 112 pixels, and clear on a white background.' },
          { kind: 'text', name: 'logoWidth', label: 'Logo width', property: 'width', format: 'integer', placeholder: 'Pixels', half: true, when: (d) => d.logo !== '' },
          { kind: 'text', name: 'logoHeight', label: 'Logo height', property: 'height', format: 'integer', placeholder: 'Pixels', half: true, when: (d) => d.logo !== '' },
          { kind: 'list', name: 'images', label: 'Any photos of the organisation?', property: 'image', format: 'url', hint: 'Your premises, team or work.' },
        ],
      },
    ],
  },
  {
    id: 'people',
    title: 'People and history',
    intro: 'Where the organisation came from, who leads it and what it belongs to.',
    groups: [
      {
        title: 'Beginnings',
        fields: [
          { kind: 'text', name: 'foundingDate', label: 'When was it founded?', property: 'foundingDate', format: 'date', placeholder: '2015 or 2015-03-28', half: true },
          { kind: 'text', name: 'foundingLocation', label: 'Where was it founded?', property: 'foundingLocation', placeholder: 'Bristol, United Kingdom', half: true },
        ],
      },
      {
        title: 'People',
        fields: [
          rows<RowOf<'people'>>('people', {
            label: 'Who are the founders and key people?',
            property: 'founder, employee, member',
            hint: 'Each person gets their own entry, linked to the organisation.',
            noun: 'person',
            blank: { name: '', jobTitle: '', roles: ['founder'], description: '', url: '', image: '', sameAs: [] },
            needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Full name', property: 'name', half: true },
              { kind: 'text', name: 'jobTitle', label: 'Job title', property: 'jobTitle', half: true },
              { kind: 'choices', name: 'roles', label: 'Connection to the organisation', options: options.personRoles },
              { kind: 'text', name: 'description', label: 'Short biography', property: 'description', multiline: true },
              { kind: 'text', name: 'url', label: 'Profile page on your site', property: 'url', format: 'url', placeholder: '/about/jane-smith', half: true },
              { kind: 'text', name: 'image', label: 'Photo address', property: 'image', format: 'url', half: true },
              { kind: 'list', name: 'sameAs', label: 'Profiles elsewhere', property: 'sameAs', format: 'url', placeholder: 'https://www.linkedin.com/in/…' },
            ],
          }),
        ],
      },
      {
        title: 'Size',
        intro: 'Give an exact number or a range.',
        fields: [
          { kind: 'text', name: 'employees', label: 'How many people work there?', property: 'numberOfEmployees', format: 'integer' },
          { kind: 'text', name: 'employeesMin', label: 'Or at least', property: 'minValue', format: 'integer', half: true, when: (d) => d.employees === '' },
          { kind: 'text', name: 'employeesMax', label: 'And at most', property: 'maxValue', format: 'integer', half: true, when: (d) => d.employees === '' },
        ],
      },
      {
        title: 'Parent company, subsidiaries and brands',
        extra: true,
        fields: [
          { kind: 'text', name: 'parentName', label: 'Is it owned by another organisation?', property: 'parentOrganization', placeholder: 'Parent organisation’s name', half: true },
          { kind: 'text', name: 'parentUrl', label: 'Parent’s website', property: 'url', format: 'url', half: true },
          rows<RowOf<'subOrganizations'>>('subOrganizations', {
            label: 'Does it own other organisations?', property: 'subOrganization', noun: 'subsidiary',
            blank: { name: '', url: '' }, needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Name', property: 'name', half: true },
              { kind: 'text', name: 'url', label: 'Website', property: 'url', format: 'url', half: true },
            ],
          }),
          rows<RowOf<'brands'>>('brands', {
            label: 'Does it trade under separate brands?', property: 'brand', noun: 'brand',
            blank: { name: '', url: '', logo: '' }, needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Brand name', property: 'name' },
              { kind: 'text', name: 'url', label: 'Website', property: 'url', format: 'url', half: true },
              { kind: 'text', name: 'logo', label: 'Logo address', property: 'logo', format: 'url', half: true },
            ],
          }),
        ],
      },
    ],
  },
  {
    id: 'contact',
    title: 'Contact',
    intro: 'Only add details you already publish. This schema is visible to anyone.',
    groups: [
      {
        title: 'Main contact details',
        fields: [
          { kind: 'text', name: 'telephone', label: 'What is the main phone number?', property: 'telephone', format: 'tel', placeholder: '+44 20 7946 0000', half: true },
          { kind: 'text', name: 'email', label: 'What is the main email address?', property: 'email', format: 'email', placeholder: 'hello@example.com', half: true },
          { kind: 'text', name: 'faxNumber', label: 'Do you still use a fax number?', property: 'faxNumber', format: 'tel', half: true },
        ],
      },
      {
        title: 'Departments',
        fields: [
          rows<RowOf<'contactPoints'>>('contactPoints', {
            label: 'Can people contact specific teams?', property: 'contactPoint', noun: 'contact point',
            hint: 'Such as customer service, sales or the press office.',
            blank: { contactType: '', telephone: '', email: '', url: '', areaServed: [], availableLanguage: [], contactOption: [], days: [], opens: '', closes: '' },
            needs: ['contactType'],
            fields: [
              { kind: 'text', name: 'contactType', label: 'Team or purpose', property: 'contactType', suggestions: options.contactTypes, placeholder: 'customer service', half: true },
              { kind: 'text', name: 'telephone', label: 'Phone', property: 'telephone', format: 'tel', half: true },
              { kind: 'text', name: 'email', label: 'Email', property: 'email', format: 'email', half: true },
              { kind: 'text', name: 'url', label: 'Contact page', property: 'url', format: 'url', placeholder: '/contact', half: true },
              { kind: 'list', name: 'availableLanguage', label: 'Languages spoken', property: 'availableLanguage', format: 'language', suggestions: options.languageTags, placeholder: 'en' },
              { kind: 'list', name: 'areaServed', label: 'Countries covered', property: 'areaServed', options: options.countries },
              { kind: 'choices', name: 'contactOption', label: 'Phone line features', property: 'contactOption', options: options.contactOptions },
              { kind: 'choices', name: 'days', label: 'Days available', property: 'hoursAvailable', options: options.days },
              { kind: 'text', name: 'opens', label: 'From', property: 'opens', time: true, half: true },
              { kind: 'text', name: 'closes', label: 'Until', property: 'closes', time: true, half: true },
            ],
          }),
        ],
      },
    ],
  },
  {
    id: 'location',
    title: 'Location and hours',
    intro: 'Where you are based, when you are open and the places you serve.',
    groups: [
      {
        title: 'Main address',
        fields: [
          { kind: 'text', name: 'street', label: 'Street address', property: 'streetAddress', placeholder: '12 Harbour Street' },
          { kind: 'text', name: 'locality', label: 'Town or city', property: 'addressLocality', half: true },
          { kind: 'text', name: 'region', label: 'County, state or region', property: 'addressRegion', half: true },
          { kind: 'text', name: 'postalCode', label: 'Postcode', property: 'postalCode', half: true },
          { kind: 'select', name: 'country', label: 'Country', property: 'addressCountry', options: options.countries, empty: 'Choose a country', half: true },
        ],
      },
      {
        title: 'Opening hours',
        fields: [
          rows<RowOf<'openingHours'>>('openingHours', {
            label: 'When are you open to visitors?', property: 'openingHoursSpecification', noun: 'set of hours',
            hint: 'Group days that share the same hours. Add dates for seasonal or holiday hours.',
            blank: { days: [], closed: false, opens: '', closes: '', validFrom: '', validThrough: '' },
            needs: [],
            fields: [
              { kind: 'choices', name: 'days', label: 'Days', property: 'dayOfWeek', options: options.days },
              { kind: 'toggle', name: 'closed', label: 'Closed all day' },
              { kind: 'text', name: 'opens', label: 'Opens', property: 'opens', time: true, half: true, when: isOpenDay },
              { kind: 'text', name: 'closes', label: 'Closes', property: 'closes', time: true, half: true, when: isOpenDay },
              { kind: 'text', name: 'validFrom', label: 'Only from', property: 'validFrom', format: 'date', placeholder: '2026-12-24', half: true },
              { kind: 'text', name: 'validThrough', label: 'Only until', property: 'validThrough', format: 'date', placeholder: '2027-01-02', half: true },
            ],
          }),
        ],
      },
      {
        title: 'Visiting and paying',
        when: isLocal,
        fields: [
          { kind: 'text', name: 'priceRange', label: 'How expensive are you?', property: 'priceRange', placeholder: '££ or £10–£25', hint: 'Under 100 characters.', half: true },
          { kind: 'text', name: 'currenciesAccepted', label: 'Which currency do you take?', property: 'currenciesAccepted', format: 'currency', suggestions: options.currencies, placeholder: 'GBP', half: true },
          { kind: 'list', name: 'paymentAccepted', label: 'How can people pay?', property: 'paymentAccepted', suggestions: options.paymentMethods },
        ],
      },
      {
        title: 'Areas you serve',
        fields: [
          rows<RowOf<'areasServed'>>('areasServed', {
            label: 'Which places do you serve?', property: 'areaServed', noun: 'area',
            blank: { areaType: 'Country', name: '' }, needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Place name', property: 'name', placeholder: 'United Kingdom', half: true },
              { kind: 'select', name: 'areaType', label: 'Type of place', property: '@type', options: options.areaTypes, half: true },
            ],
          }),
        ],
      },
      {
        title: 'Map position, facilities and other sites',
        extra: true,
        fields: [
          { kind: 'text', name: 'latitude', label: 'Latitude', property: 'latitude', format: 'number', placeholder: '51.44936', half: true, hint: 'Right-click your building in Google Maps to copy both.' },
          { kind: 'text', name: 'longitude', label: 'Longitude', property: 'longitude', format: 'number', placeholder: '-2.59821', half: true, hint: 'Five decimal places or more is best.' },
          { kind: 'text', name: 'mapUrl', label: 'Link to you on a map', property: 'hasMap', format: 'url' },
          { kind: 'list', name: 'amenities', label: 'What facilities do you have?', property: 'amenityFeature', placeholder: 'Step-free access' },
          rows<RowOf<'locations'>>('locations', {
            label: 'Do you have other sites?', property: 'location', noun: 'site',
            blank: { name: '', telephone: '', url: '', street: '', locality: '', region: '', postalCode: '', country: '' },
            needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Site name', property: 'name', placeholder: 'Leeds office', half: true },
              { kind: 'text', name: 'telephone', label: 'Phone', property: 'telephone', format: 'tel', half: true },
              { kind: 'text', name: 'street', label: 'Street address', property: 'streetAddress' },
              { kind: 'text', name: 'locality', label: 'Town or city', property: 'addressLocality', half: true },
              { kind: 'text', name: 'region', label: 'County, state or region', property: 'addressRegion', half: true },
              { kind: 'text', name: 'postalCode', label: 'Postcode', property: 'postalCode', half: true },
              { kind: 'select', name: 'country', label: 'Country', property: 'addressCountry', options: options.countries, empty: 'Choose a country', half: true },
              { kind: 'text', name: 'url', label: 'Page about this site', property: 'url', format: 'url' },
            ],
          }),
        ],
      },
    ],
  },
  {
    id: 'profiles',
    title: 'Online profiles',
    intro: 'Links that confirm who you are. They help search engines connect your website to what they already know about you.',
    groups: [
      {
        title: 'Reference sites',
        intro: 'These carry the most weight for identity.',
        fields: [
          { kind: 'text', name: 'wikipedia', label: 'Wikipedia', property: 'sameAs', format: 'url', placeholder: 'https://en.wikipedia.org/wiki/…' },
          { kind: 'text', name: 'wikidata', label: 'Wikidata', property: 'sameAs', format: 'url', placeholder: 'https://www.wikidata.org/wiki/Q…' },
          { kind: 'text', name: 'crunchbase', label: 'Crunchbase', property: 'sameAs', format: 'url', placeholder: 'https://www.crunchbase.com/organization/…' },
          { kind: 'text', name: 'googleBusiness', label: 'Google Business Profile', property: 'sameAs', format: 'url', placeholder: 'https://maps.google.com/?cid=…' },
        ],
      },
      {
        title: 'Social profiles',
        fields: [
          { kind: 'text', name: 'linkedin', label: 'LinkedIn', property: 'sameAs', format: 'url', placeholder: 'https://www.linkedin.com/company/…' },
          { kind: 'text', name: 'facebook', label: 'Facebook', property: 'sameAs', format: 'url', placeholder: 'https://www.facebook.com/…', half: true },
          { kind: 'text', name: 'instagram', label: 'Instagram', property: 'sameAs', format: 'url', placeholder: 'https://www.instagram.com/…', half: true },
          { kind: 'text', name: 'x', label: 'X', property: 'sameAs', format: 'url', placeholder: 'https://x.com/…', half: true },
          { kind: 'text', name: 'youtube', label: 'YouTube', property: 'sameAs', format: 'url', placeholder: 'https://www.youtube.com/@…', half: true },
          { kind: 'text', name: 'tiktok', label: 'TikTok', property: 'sameAs', format: 'url', placeholder: 'https://www.tiktok.com/@…', half: true },
          { kind: 'text', name: 'pinterest', label: 'Pinterest', property: 'sameAs', format: 'url', placeholder: 'https://www.pinterest.com/…', half: true },
          { kind: 'text', name: 'github', label: 'GitHub', property: 'sameAs', format: 'url', placeholder: 'https://github.com/…', half: true },
        ],
      },
      {
        title: 'Anywhere else',
        fields: [
          { kind: 'list', name: 'otherProfiles', label: 'Any other pages about you?', property: 'sameAs', format: 'url', hint: 'Official register entries, trade directories or review sites.' },
        ],
      },
    ],
  },
  {
    id: 'offer',
    title: 'What you offer',
    intro: 'Your services and products, and the subjects you know best.',
    groups: [
      {
        title: 'Services and product ranges',
        fields: [
          rows<RowOf<'offerings'>>('offerings', {
            label: 'What do you provide?', property: 'hasOfferCatalog', noun: 'service or range',
            hint: 'Stick to the main ones. Individual products belong on their own pages.',
            blank: { kind: 'Service', name: '', description: '', url: '' }, needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Name', property: 'name', half: true },
              { kind: 'select', name: 'kind', label: 'Type', property: '@type', options: options.offeringKinds, half: true },
              { kind: 'text', name: 'description', label: 'Short description', property: 'description', multiline: true },
              { kind: 'text', name: 'url', label: 'Page about it', property: 'url', format: 'url', placeholder: '/services/…' },
            ],
          }),
        ],
      },
      {
        title: 'Expertise',
        fields: [
          rows<RowOf<'topics'>>('topics', {
            label: 'What subjects are you expert in?', property: 'knowsAbout', noun: 'subject',
            hint: 'A Wikipedia or Wikidata link removes any doubt about what you mean.',
            blank: { name: '', url: '' }, needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Subject', property: 'name', half: true },
              { kind: 'text', name: 'url', label: 'Reference link', property: 'sameAs', format: 'url', half: true },
            ],
          }),
          { kind: 'list', name: 'knowsLanguage', label: 'Which languages do you work in?', property: 'knowsLanguage', format: 'language', suggestions: options.languageTags, placeholder: 'en' },
        ],
      },
    ],
  },
  {
    id: 'trust',
    title: 'Trust and policies',
    intro: 'Evidence that others recognise you, and the standards you publish.',
    groups: [
      {
        title: 'Recognition',
        fields: [
          { kind: 'list', name: 'awards', label: 'Have you won any awards?', property: 'award', placeholder: 'Best Small Bakery 2025' },
          rows<RowOf<'certifications'>>('certifications', {
            label: 'Do you hold any certifications?', property: 'hasCertification', noun: 'certification',
            blank: { name: '', issuedBy: '', number: '', url: '' }, needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Certification', property: 'name', placeholder: 'ISO 9001', half: true },
              { kind: 'text', name: 'issuedBy', label: 'Issued by', property: 'issuedBy', half: true },
              { kind: 'text', name: 'number', label: 'Certificate number', property: 'certificationIdentification', half: true },
              { kind: 'text', name: 'url', label: 'Link to proof', property: 'url', format: 'url', half: true },
            ],
          }),
          rows<RowOf<'memberOf'>>('memberOf', {
            label: 'Do you belong to any trade or professional bodies?', property: 'memberOf', noun: 'membership',
            blank: { name: '', url: '' }, needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Body', property: 'name', half: true },
              { kind: 'text', name: 'url', label: 'Website', property: 'url', format: 'url', half: true },
            ],
          }),
        ],
      },
      {
        title: 'Customer rating',
        extra: true,
        intro: 'Only add this if the reviews appear on your homepage. Google does not show stars for ratings an organisation publishes about itself.',
        fields: [
          { kind: 'text', name: 'ratingValue', label: 'Average rating', property: 'ratingValue', format: 'number', placeholder: '4.7', half: true },
          { kind: 'text', name: 'ratingBest', label: 'Out of', property: 'bestRating', format: 'number', placeholder: '5', half: true },
          { kind: 'text', name: 'ratingCount', label: 'Number of reviews', property: 'reviewCount', format: 'integer', half: true },
        ],
      },
      {
        title: 'Published policies',
        extra: true,
        intro: 'Link to any of these you have a page for.',
        fields: [
          { kind: 'text', name: 'publishingPrinciples', label: 'Editorial or publishing principles', property: 'publishingPrinciples', format: 'url' },
          { kind: 'text', name: 'ethicsPolicy', label: 'Ethics policy', property: 'ethicsPolicy', format: 'url', half: true },
          { kind: 'text', name: 'diversityPolicy', label: 'Diversity policy', property: 'diversityPolicy', format: 'url', half: true },
          { kind: 'text', name: 'correctionsPolicy', label: 'Corrections policy', property: 'correctionsPolicy', format: 'url', half: true },
          { kind: 'text', name: 'actionableFeedbackPolicy', label: 'Feedback policy', property: 'actionableFeedbackPolicy', format: 'url', half: true },
          { kind: 'text', name: 'ownershipFundingInfo', label: 'Ownership and funding', property: 'ownershipFundingInfo', format: 'url', half: true },
          { kind: 'text', name: 'unnamedSourcesPolicy', label: 'Unnamed sources policy', property: 'unnamedSourcesPolicy', format: 'url', half: true },
          { kind: 'text', name: 'masthead', label: 'Masthead', property: 'masthead', format: 'url', half: true, when: isNews },
          { kind: 'text', name: 'missionCoverage', label: 'Mission and coverage priorities', property: 'missionCoveragePrioritiesPolicy', format: 'url', half: true, when: isNews },
          { kind: 'text', name: 'verificationPolicy', label: 'Fact-checking policy', property: 'verificationFactCheckingPolicy', format: 'url', half: true, when: isNews },
        ],
      },
    ],
  },
  {
    id: 'registration',
    title: 'Registration',
    intro: 'Official numbers that identify the organisation beyond doubt. Add the ones you are happy to publish.',
    groups: [
      {
        title: 'Company and tax numbers',
        fields: [
          rows<RowOf<'companyNumbers'>>('companyNumbers', {
            label: 'Are you on any official registers?', property: 'identifier', noun: 'registration',
            hint: 'Such as Companies House, the Charity Commission or an industry regulator.',
            blank: { name: '', value: '', url: '' }, needs: ['name', 'value'],
            fields: [
              { kind: 'text', name: 'name', label: 'Register', property: 'name', placeholder: 'Companies House', half: true },
              { kind: 'text', name: 'value', label: 'Your number', property: 'value', placeholder: '01234567', half: true },
              { kind: 'text', name: 'url', label: 'Link to the entry', property: 'url', format: 'url' },
            ],
          }),
          { kind: 'text', name: 'vatID', label: 'VAT number', property: 'vatID', placeholder: 'GB123456789', half: true },
          { kind: 'text', name: 'taxID', label: 'Tax ID', property: 'taxID', half: true },
          { kind: 'text', name: 'tickerSymbol', label: 'Stock ticker', property: 'tickerSymbol', placeholder: 'LSE: EXPL', half: true, when: (d) => d.orgType === 'Corporation' },
          { kind: 'select', name: 'nonprofitStatus', label: 'Does it have nonprofit status?', property: 'nonprofitStatus', options: options.nonprofitStatuses, empty: 'No, or not sure' },
        ],
      },
      {
        title: 'International identifiers',
        extra: true,
        intro: 'D-U-N-S, LEI and GLN numbers are also added as iso6523Code, the form Google prefers.',
        fields: [
          { kind: 'text', name: 'duns', label: 'D-U-N-S number', property: 'duns', format: 'duns', half: true },
          { kind: 'text', name: 'leiCode', label: 'LEI code', property: 'leiCode', format: 'lei', half: true },
          { kind: 'text', name: 'gln', label: 'Global Location Number', property: 'globalLocationNumber', format: 'gln', half: true },
          { kind: 'text', name: 'naics', label: 'NAICS industry code', property: 'naics', half: true },
          { kind: 'text', name: 'isicV4', label: 'ISIC industry code', property: 'isicV4', half: true, hint: 'The first four digits of a UK SIC code usually match.' },
          { kind: 'list', name: 'iso6523Codes', label: 'Any other ISO 6523 codes?', property: 'iso6523Code', format: 'iso6523', placeholder: '9932:GB123456789' },
        ],
      },
    ],
  },
  {
    id: 'shop',
    title: 'Online shop',
    intro: 'Returns, delivery and loyalty details for organisations that sell online. Skip this section if you don’t.',
    groups: [
      {
        title: 'Returns',
        fields: [
          { kind: 'select', name: 'returnCategory', label: 'Do you accept returns?', property: 'returnPolicyCategory', options: options.returnCategories, empty: 'Not answered' },
          { kind: 'text', name: 'returnDays', label: 'How many days do customers have?', property: 'merchantReturnDays', format: 'integer', half: true, when: (d) => d.returnCategory === 'MerchantReturnFiniteReturnWindow' },
          { kind: 'list', name: 'returnCountries', label: 'Which countries does this policy cover?', property: 'applicableCountry', options: options.countries },
          { kind: 'text', name: 'returnLink', label: 'Where is the full policy?', property: 'merchantReturnLink', format: 'url', placeholder: '/returns', hint: 'This link alone is enough if you would rather not fill in the rest.' },
        ],
      },
      {
        title: 'How returns work',
        when: (d) => d.returnCategory !== '' && d.returnCategory !== 'MerchantReturnNotPermitted',
        fields: [
          { kind: 'choices', name: 'returnMethods', label: 'How can items be returned?', property: 'returnMethod', options: options.returnMethods },
          { kind: 'choices', name: 'refundTypes', label: 'What do customers get back?', property: 'refundType', options: options.refundTypes },
          { kind: 'select', name: 'returnFees', label: 'Who pays for the return?', property: 'returnFees', options: options.returnFees, empty: 'Not answered' },
          { kind: 'text', name: 'returnFeeAmount', label: 'Return postage fee', property: 'returnShippingFeesAmount', format: 'number', placeholder: '3.50', half: true, when: (d) => d.returnFees === 'ReturnShippingFees' },
          { kind: 'text', name: 'returnFeeCurrency', label: 'Currency', property: 'currency', format: 'currency', placeholder: 'GBP', suggestions: options.currencies, half: true, when: (d) => d.returnFees === 'ReturnShippingFees' },
          { kind: 'select', name: 'returnDestination', label: 'Which country are items sent back to?', property: 'returnPolicyCountry', options: options.countries, empty: 'Choose a country' },
        ],
      },
      {
        title: 'Delivery',
        fields: [
          rows<RowOf<'shipping'>>('shipping', {
            label: 'What delivery options do you offer?', property: 'hasShippingService', noun: 'delivery option',
            blank: { name: '', description: '', countries: [], rate: '', currency: 'GBP', freeOver: '', handlingMin: '', handlingMax: '', transitMin: '', transitMax: '' },
            needs: ['name'],
            fields: [
              { kind: 'text', name: 'name', label: 'Name', property: 'name', placeholder: 'Standard delivery' },
              { kind: 'text', name: 'description', label: 'Short description', property: 'description' },
              { kind: 'list', name: 'countries', label: 'Delivers to', property: 'shippingDestination', options: options.countries, hint: 'Leave blank for worldwide.' },
              { kind: 'text', name: 'rate', label: 'Cost', property: 'shippingRate', format: 'number', placeholder: '3.99, or 0 if free', half: true },
              { kind: 'text', name: 'currency', label: 'Currency', property: 'currency', format: 'currency', suggestions: options.currencies, half: true },
              { kind: 'text', name: 'freeOver', label: 'Free for orders of at least', property: 'orderValue', format: 'number', placeholder: '50', half: true },
              { kind: 'text', name: 'handlingMin', label: 'Fewest days to dispatch', property: 'handlingTime', format: 'integer', half: true },
              { kind: 'text', name: 'handlingMax', label: 'Most days to dispatch', property: 'handlingTime', format: 'integer', half: true },
              { kind: 'text', name: 'transitMin', label: 'Fewest days in transit', property: 'transitTime', format: 'integer', half: true },
              { kind: 'text', name: 'transitMax', label: 'Most days in transit', property: 'transitTime', format: 'integer', half: true },
            ],
          }),
        ],
      },
      {
        title: 'Loyalty scheme',
        extra: true,
        fields: [
          { kind: 'text', name: 'loyaltyName', label: 'What is your loyalty scheme called?', property: 'hasMemberProgram' },
          { kind: 'text', name: 'loyaltyDescription', label: 'What do members get?', property: 'description', multiline: true },
          { kind: 'text', name: 'loyaltyUrl', label: 'Where can people join?', property: 'url', format: 'url' },
          rows<RowOf<'loyaltyTiers'>>('loyaltyTiers', {
            label: 'What membership levels are there?', property: 'hasTiers', noun: 'level',
            hint: 'Add one level even if everyone gets the same benefits.',
            blank: { name: '', benefits: [], requirement: '', points: '', url: '' }, needs: ['name', 'benefits'],
            fields: [
              { kind: 'text', name: 'name', label: 'Level name', property: 'name', placeholder: 'Silver' },
              { kind: 'choices', name: 'benefits', label: 'Benefits', property: 'hasTierBenefit', options: options.tierBenefits },
              { kind: 'text', name: 'points', label: 'Points earned per unit spent', property: 'membershipPointsEarned', format: 'number', half: true, when: earnsPoints },
              { kind: 'text', name: 'requirement', label: 'How to qualify', property: 'hasTierRequirement', half: true, hint: 'Leave blank if it is free to join.' },
              { kind: 'text', name: 'url', label: 'Page about this level', property: 'url', format: 'url' },
            ],
          }),
        ],
      },
    ],
  },
];

export const isGroupOption = (o: Option | OptionGroup): o is OptionGroup => 'options' in o;
