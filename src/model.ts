/**
 * The questionnaire's answers. Everything is held as the user typed it; the
 * schema generator decides what is complete enough to publish.
 */

export type Row = { id: string };

export type TopicRow = Row & { name: string; url: string };

export type PersonRow = Row & {
  name: string;
  jobTitle: string;
  roles: string[];
  description: string;
  url: string;
  image: string;
  sameAs: string[];
};

export type LinkedOrgRow = Row & { name: string; url: string };
export type BrandRow = Row & { name: string; url: string; logo: string };

export type ContactRow = Row & {
  contactType: string;
  telephone: string;
  email: string;
  url: string;
  areaServed: string[];
  availableLanguage: string[];
  contactOption: string[];
  days: string[];
  opens: string;
  closes: string;
};

export type HoursRow = Row & {
  days: string[];
  closed: boolean;
  opens: string;
  closes: string;
  validFrom: string;
  validThrough: string;
};

export type AreaRow = Row & { areaType: string; name: string };

export type LocationRow = Row & {
  name: string;
  telephone: string;
  url: string;
  street: string;
  locality: string;
  region: string;
  postalCode: string;
  country: string;
};

export type OfferingRow = Row & {
  kind: string;
  name: string;
  description: string;
  url: string;
};

export type CertificationRow = Row & {
  name: string;
  issuedBy: string;
  number: string;
  url: string;
};

export type IdentifierRow = Row & { name: string; value: string; url: string };

export type ShippingRow = Row & {
  name: string;
  description: string;
  countries: string[];
  rate: string;
  currency: string;
  freeOver: string;
  handlingMin: string;
  handlingMax: string;
  transitMin: string;
  transitMax: string;
};

export type TierRow = Row & {
  name: string;
  benefits: string[];
  requirement: string;
  points: string;
  url: string;
};

export type FormData = {
  // Homepage
  siteUrl: string;
  siteName: string;
  siteAlternateNames: string[];
  pageTitle: string;
  pageDescription: string;
  language: string;
  pageImage: string;
  pageImageWidth: string;
  pageImageHeight: string;
  pageImageCaption: string;
  datePublished: string;
  dateModified: string;
  significantLinks: string[];
  searchUrl: string;
  copyrightYear: string;
  termsUrl: string;

  // Organisation
  orgType: string;
  orgName: string;
  legalName: string;
  orgAlternateNames: string[];
  slogan: string;
  description: string;
  disambiguatingDescription: string;
  logo: string;
  logoWidth: string;
  logoHeight: string;
  images: string[];

  // People and history
  foundingDate: string;
  foundingLocation: string;
  people: PersonRow[];
  employees: string;
  employeesMin: string;
  employeesMax: string;
  parentName: string;
  parentUrl: string;
  subOrganizations: LinkedOrgRow[];
  brands: BrandRow[];

  // Contact
  telephone: string;
  email: string;
  faxNumber: string;
  contactPoints: ContactRow[];

  // Location
  street: string;
  locality: string;
  region: string;
  postalCode: string;
  country: string;
  latitude: string;
  longitude: string;
  mapUrl: string;
  openingHours: HoursRow[];
  priceRange: string;
  currenciesAccepted: string;
  paymentAccepted: string[];
  amenities: string[];
  locations: LocationRow[];
  areasServed: AreaRow[];

  // Profiles
  linkedin: string;
  facebook: string;
  instagram: string;
  x: string;
  youtube: string;
  tiktok: string;
  pinterest: string;
  github: string;
  wikipedia: string;
  wikidata: string;
  crunchbase: string;
  googleBusiness: string;
  otherProfiles: string[];

  // What you offer
  topics: TopicRow[];
  offerings: OfferingRow[];
  knowsLanguage: string[];

  // Trust and policies
  awards: string[];
  certifications: CertificationRow[];
  memberOf: LinkedOrgRow[];
  ratingValue: string;
  ratingCount: string;
  ratingBest: string;
  publishingPrinciples: string;
  ethicsPolicy: string;
  diversityPolicy: string;
  correctionsPolicy: string;
  actionableFeedbackPolicy: string;
  ownershipFundingInfo: string;
  unnamedSourcesPolicy: string;
  masthead: string;
  missionCoverage: string;
  verificationPolicy: string;

  // Registration
  companyNumbers: IdentifierRow[];
  vatID: string;
  taxID: string;
  leiCode: string;
  duns: string;
  gln: string;
  iso6523Codes: string[];
  naics: string;
  isicV4: string;
  tickerSymbol: string;
  nonprofitStatus: string;

  // Online shop
  returnCategory: string;
  returnDays: string;
  returnCountries: string[];
  returnDestination: string;
  returnMethods: string[];
  returnFees: string;
  returnFeeAmount: string;
  returnFeeCurrency: string;
  refundTypes: string[];
  returnLink: string;
  shipping: ShippingRow[];
  loyaltyName: string;
  loyaltyDescription: string;
  loyaltyUrl: string;
  loyaltyTiers: TierRow[];
};

export const blankForm: FormData = {
  siteUrl: '', siteName: '', siteAlternateNames: [], pageTitle: '', pageDescription: '',
  language: '', pageImage: '', pageImageWidth: '', pageImageHeight: '', pageImageCaption: '',
  datePublished: '', dateModified: '', significantLinks: [], searchUrl: '', copyrightYear: '',
  termsUrl: '',

  orgType: 'Organization', orgName: '', legalName: '', orgAlternateNames: [], slogan: '',
  description: '', disambiguatingDescription: '', logo: '', logoWidth: '', logoHeight: '',
  images: [],

  foundingDate: '', foundingLocation: '', people: [], employees: '', employeesMin: '',
  employeesMax: '', parentName: '', parentUrl: '', subOrganizations: [], brands: [],

  telephone: '', email: '', faxNumber: '', contactPoints: [],

  street: '', locality: '', region: '', postalCode: '', country: '', latitude: '',
  longitude: '', mapUrl: '', openingHours: [], priceRange: '', currenciesAccepted: '',
  paymentAccepted: [], amenities: [], locations: [], areasServed: [],

  linkedin: '', facebook: '', instagram: '', x: '', youtube: '', tiktok: '', pinterest: '',
  github: '', wikipedia: '', wikidata: '', crunchbase: '', googleBusiness: '',
  otherProfiles: [],

  topics: [], offerings: [], knowsLanguage: [],

  awards: [], certifications: [], memberOf: [], ratingValue: '', ratingCount: '',
  ratingBest: '', publishingPrinciples: '', ethicsPolicy: '', diversityPolicy: '',
  correctionsPolicy: '', actionableFeedbackPolicy: '', ownershipFundingInfo: '',
  unnamedSourcesPolicy: '', masthead: '', missionCoverage: '', verificationPolicy: '',

  companyNumbers: [], vatID: '', taxID: '', leiCode: '', duns: '', gln: '', iso6523Codes: [],
  naics: '', isicV4: '', tickerSymbol: '', nonprofitStatus: '',

  returnCategory: '', returnDays: '', returnCountries: [], returnDestination: '',
  returnMethods: [], returnFees: '', returnFeeAmount: '', returnFeeCurrency: '',
  refundTypes: [], returnLink: '', shipping: [], loyaltyName: '', loyaltyDescription: '',
  loyaltyUrl: '', loyaltyTiers: [],
};

/** Rebuild saved answers, ignoring anything whose shape no longer matches. */
export function restoreForm(saved: unknown): FormData {
  if (typeof saved !== 'object' || saved === null) return blankForm;
  const source = saved as Record<string, unknown>;
  const entries = Object.entries(blankForm).map(([key, blank]) => {
    const value = source[key];
    const matches = Array.isArray(blank) ? Array.isArray(value) : typeof value === typeof blank;
    return [key, matches ? value : blank];
  });
  return Object.fromEntries(entries) as FormData;
}

/** True when nothing has been answered in a value (rows ignore their own id). */
export function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null || value === false) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.every(isEmpty);
  if (typeof value === 'object') {
    return Object.entries(value).every(([key, inner]) => key === 'id' || isEmpty(inner));
  }
  return false;
}
