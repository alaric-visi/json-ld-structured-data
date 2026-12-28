import type { FormData, HoursRow, PersonRow, ShippingRow } from '../model';
import { isLocalBusiness } from '../options';
import { homepageUrl, tidyUrl, toNumber } from '../validate';
import { enumValue, enumValues, prune, ref, type Draft, type JsonObject } from './json';

type Node = { [key: string]: Draft };

/**
 * Turn the answers into one linked graph:
 *
 *   WebSite ──publisher──▶ Organization ◀──about, mainEntity── WebPage
 *      ▲────────────────────isPartOf───────────────────────────────┘
 *
 * People, the logo and the main image are nodes of their own so that several
 * places can refer to them by @id.
 */
export function buildSchema(data: FormData): JsonObject {
  const home = homepageUrl(data.siteUrl);
  // With no homepage yet, "#organization" is still valid: it resolves against the page.
  const id = (fragment: string) => `${home ?? ''}#${fragment}`;
  const url = (value: string) => tidyUrl(value, home);
  const urls = (values: string[]) => values.map(url);

  const ids = {
    website: id('website'),
    webpage: id('webpage'),
    organization: id('organization'),
    logo: id('logo'),
    image: id('primaryimage'),
  };

  const named = data.people.filter((person) => person.name.trim());
  const personIds = uniquePersonIds(named).map(id);
  const peopleWithRole = (role: string) =>
    named.flatMap((person, i) => (person.roles.includes(role) ? [ref(personIds[i])] : []));

  const website: Node = {
    '@type': 'WebSite',
    '@id': ids.website,
    url: home,
    name: data.siteName,
    alternateName: data.siteAlternateNames,
    inLanguage: data.language,
    publisher: ref(ids.organization),
    copyrightYear: toNumber(data.copyrightYear),
    copyrightHolder: data.copyrightYear ? ref(ids.organization) : undefined,
    usageInfo: url(data.termsUrl),
    potentialAction: data.searchUrl.includes('{search_term_string}')
      ? {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: url(data.searchUrl) },
          'query-input': 'required name=search_term_string',
        }
      : undefined,
  };

  const webpage: Node = {
    '@type': 'WebPage',
    '@id': ids.webpage,
    url: home,
    name: data.pageTitle,
    description: data.pageDescription,
    inLanguage: data.language,
    isPartOf: ref(ids.website),
    about: ref(ids.organization),
    mainEntity: ref(ids.organization),
    primaryImageOfPage: data.pageImage ? ref(ids.image) : undefined,
    datePublished: data.datePublished,
    dateModified: data.dateModified,
    significantLink: urls(data.significantLinks),
  };

  const image = data.pageImage && {
    '@type': 'ImageObject',
    '@id': ids.image,
    url: url(data.pageImage),
    contentUrl: url(data.pageImage),
    width: toNumber(data.pageImageWidth),
    height: toNumber(data.pageImageHeight),
    caption: data.pageImageCaption,
  };

  const logo = data.logo && {
    '@type': 'ImageObject',
    '@id': ids.logo,
    url: url(data.logo),
    contentUrl: url(data.logo),
    width: toNumber(data.logoWidth),
    height: toNumber(data.logoHeight),
    caption: data.orgName,
  };

  const people = named.map((person, i) => ({
    '@type': 'Person',
    '@id': personIds[i],
    name: person.name,
    jobTitle: person.jobTitle,
    description: person.description,
    url: url(person.url),
    image: url(person.image),
    worksFor: person.roles.includes('employee') ? ref(ids.organization) : undefined,
    sameAs: urls(person.sameAs),
  }));

  const organization: Node = {
    '@type': data.orgType,
    '@id': ids.organization,
    name: data.orgName,
    legalName: data.legalName,
    alternateName: data.orgAlternateNames,
    url: home,
    description: data.description,
    disambiguatingDescription: data.disambiguatingDescription,
    slogan: data.slogan,
    logo: data.logo ? ref(ids.logo) : undefined,
    image: [data.logo ? ref(ids.logo) : undefined, ...urls(data.images)],

    telephone: data.telephone,
    email: data.email,
    faxNumber: data.faxNumber,
    address: postalAddress(data),
    contactPoint: contactPoints(data, url),
    ...premises(data, url),
    areaServed: data.areasServed
      .filter((area) => area.name.trim())
      .map((area) => ({ '@type': area.areaType, name: area.name })),

    foundingDate: data.foundingDate,
    foundingLocation: data.foundingLocation && { '@type': 'Place', name: data.foundingLocation },
    founder: peopleWithRole('founder'),
    employee: peopleWithRole('employee'),
    member: peopleWithRole('member'),
    numberOfEmployees: data.employees
      ? { '@type': 'QuantitativeValue', value: toNumber(data.employees) }
      : {
          '@type': 'QuantitativeValue',
          minValue: toNumber(data.employeesMin),
          maxValue: toNumber(data.employeesMax),
        },
    parentOrganization: data.parentName && {
      '@type': 'Organization',
      name: data.parentName,
      url: url(data.parentUrl),
    },
    subOrganization: data.subOrganizations
      .filter((org) => org.name.trim())
      .map((org) => ({ '@type': 'Organization', name: org.name, url: url(org.url) })),
    brand: data.brands
      .filter((brand) => brand.name.trim())
      .map((brand) => ({
        '@type': 'Brand',
        name: brand.name,
        url: url(brand.url),
        logo: url(brand.logo),
      })),

    knowsAbout: data.topics
      .filter((topic) => topic.name.trim())
      .map((topic) =>
        topic.url ? { '@type': 'Thing', name: topic.name, sameAs: url(topic.url) } : topic.name,
      ),
    knowsLanguage: data.knowsLanguage,
    hasOfferCatalog: offerCatalog(data, url, ids.organization),

    award: data.awards,
    hasCertification: data.certifications
      .filter((certification) => certification.name.trim())
      .map((certification) => ({
        '@type': 'Certification',
        name: certification.name,
        certificationIdentification: certification.number,
        issuedBy: { '@type': 'Organization', name: certification.issuedBy },
        url: url(certification.url),
      })),
    memberOf: data.memberOf
      .filter((org) => org.name.trim())
      .map((org) => ({ '@type': 'Organization', name: org.name, url: url(org.url) })),
    aggregateRating:
      toNumber(data.ratingValue) !== undefined && toNumber(data.ratingCount) !== undefined
        ? {
            '@type': 'AggregateRating',
            ratingValue: toNumber(data.ratingValue),
            reviewCount: toNumber(data.ratingCount),
            bestRating: toNumber(data.ratingBest) ?? 5,
          }
        : undefined,

    publishingPrinciples: url(data.publishingPrinciples),
    ethicsPolicy: url(data.ethicsPolicy),
    diversityPolicy: url(data.diversityPolicy),
    correctionsPolicy: url(data.correctionsPolicy),
    actionableFeedbackPolicy: url(data.actionableFeedbackPolicy),
    ownershipFundingInfo: url(data.ownershipFundingInfo),
    unnamedSourcesPolicy: url(data.unnamedSourcesPolicy),
    ...(data.orgType === 'NewsMediaOrganization' && {
      masthead: url(data.masthead),
      missionCoveragePrioritiesPolicy: url(data.missionCoverage),
      verificationFactCheckingPolicy: url(data.verificationPolicy),
    }),

    identifier: data.companyNumbers
      .filter((entry) => entry.name.trim() && entry.value.trim())
      .map((entry) => ({
        '@type': 'PropertyValue',
        name: entry.name,
        value: entry.value,
        url: url(entry.url),
      })),
    vatID: data.vatID,
    taxID: data.taxID,
    duns: data.duns,
    leiCode: data.leiCode,
    globalLocationNumber: data.gln,
    iso6523Code: iso6523Codes(data),
    naics: data.naics,
    isicV4: data.isicV4,
    tickerSymbol: data.orgType === 'Corporation' ? data.tickerSymbol : undefined,
    nonprofitStatus: enumValue(data.nonprofitStatus),

    hasMerchantReturnPolicy: returnPolicy(data, url),
    hasShippingService: data.shipping
      .filter((service) => service.name.trim())
      .map(shippingService),
    hasMemberProgram: memberProgram(data, url),

    sameAs: [...new Set(profiles(data).map(url))],
  };

  const graph = [website, webpage, organization, logo, image, ...people]
    .map((node) => prune(node))
    .filter((node) => node !== undefined);
  return { '@context': 'https://schema.org', '@graph': graph };
}

type Tidy = (value: string) => string;

function profiles(data: FormData): string[] {
  return [
    data.wikipedia, data.wikidata, data.crunchbase, data.googleBusiness, data.linkedin,
    data.facebook, data.instagram, data.x, data.youtube, data.tiktok, data.pinterest,
    data.github, ...data.otherProfiles,
  ].filter((value) => value.trim());
}

/** Readable ids such as "person-jane-smith", numbered if two people share a name. */
function uniquePersonIds(people: PersonRow[]): string[] {
  const seen = new Map<string, number>();
  return people.map((person) => {
    const slug = person.name
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '');
    const count = (seen.get(slug) ?? 0) + 1;
    seen.set(slug, count);
    return `person-${slug}${count > 1 ? `-${count}` : ''}`;
  });
}

type AddressParts = {
  street: string;
  locality: string;
  region: string;
  postalCode: string;
  country: string;
};

function postalAddress(parts: AddressParts): Node {
  return {
    '@type': 'PostalAddress',
    streetAddress: parts.street,
    addressLocality: parts.locality,
    addressRegion: parts.region,
    postalCode: parts.postalCode,
    addressCountry: parts.country,
  };
}

function contactPoints(data: FormData, url: Tidy): Draft[] {
  return data.contactPoints
    .filter((contact) => contact.telephone || contact.email || contact.url)
    .map((contact) => ({
      '@type': 'ContactPoint',
      contactType: contact.contactType,
      telephone: contact.telephone,
      email: contact.email,
      url: url(contact.url),
      contactOption: enumValues(contact.contactOption),
      areaServed: contact.areaServed,
      availableLanguage: contact.availableLanguage,
      hoursAvailable:
        contact.days.length > 0 && contact.opens && contact.closes
          ? {
              '@type': 'OpeningHoursSpecification',
              dayOfWeek: enumValues(contact.days),
              opens: contact.opens,
              closes: contact.closes,
            }
          : undefined,
    }));
}

function openingHours(rows: HoursRow[]): Draft[] {
  return rows
    .filter((row) => (row.days.length > 0 || row.validFrom) && (row.closed || (row.opens && row.closes)))
    .map((row) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: enumValues(row.days),
      // Midnight to midnight is how Google reads "closed all day".
      opens: row.closed ? '00:00' : row.opens,
      closes: row.closed ? '00:00' : row.closes,
      validFrom: row.validFrom,
      validThrough: row.validThrough,
    }));
}

/**
 * Opening hours, coordinates and facilities describe a place. A LocalBusiness is
 * itself a place, so carries them directly. Any other organization cannot, so
 * they go on a Place it is linked to by "location".
 */
function premises(data: FormData, url: Tidy): Node {
  const latitude = toNumber(data.latitude);
  const longitude = toNumber(data.longitude);
  const placeDetails = prune({
    geo:
      latitude !== undefined && longitude !== undefined
        ? { '@type': 'GeoCoordinates', latitude, longitude }
        : undefined,
    hasMap: url(data.mapUrl),
    openingHoursSpecification: openingHours(data.openingHours),
    amenityFeature: data.amenities.map((name) => ({
      '@type': 'LocationFeatureSpecification',
      name,
      value: true,
    })),
  }) as JsonObject | undefined;

  const otherSites = data.locations
    .filter((site) => site.name.trim())
    .map((site) => ({
      '@type': 'Place',
      name: site.name,
      url: url(site.url),
      telephone: site.telephone,
      address: postalAddress(site),
    }));

  if (isLocalBusiness(data.orgType)) {
    return {
      ...placeDetails,
      priceRange: data.priceRange,
      currenciesAccepted: data.currenciesAccepted,
      paymentAccepted: data.paymentAccepted.join(', '),
      location: otherSites,
    };
  }
  const mainSite = placeDetails && {
    '@type': 'Place',
    name: data.orgName,
    address: postalAddress(data),
    ...placeDetails,
  };
  return { location: [mainSite, ...otherSites] };
}

function offerCatalog(data: FormData, url: Tidy, organizationId: string): Draft {
  const offerings = data.offerings.filter((offering) => offering.name.trim());
  if (offerings.length === 0) return undefined;
  return {
    '@type': 'OfferCatalog',
    name: data.orgName ? `What ${data.orgName.trim()} offers` : 'What we offer',
    itemListElement: offerings.map((offering) => {
      const details = {
        name: offering.name,
        description: offering.description,
        url: url(offering.url),
      };
      return offering.kind === 'Service'
        ? {
            '@type': 'Offer',
            itemOffered: { '@type': 'Service', ...details, provider: ref(organizationId) },
          }
        : { '@type': 'OfferCatalog', ...details };
    }),
  };
}

/** Google prefers these three identifiers in their prefixed ISO 6523 form. */
function iso6523Codes(data: FormData): Draft[] {
  const prefixed = (prefix: string, value: string) => (value.trim() ? `${prefix}:${value.trim()}` : '');
  return [
    prefixed('0060', data.duns.replaceAll('-', '')),
    prefixed('0199', data.leiCode),
    prefixed('0088', data.gln),
    ...data.iso6523Codes,
  ];
}

function money(amount: string, currency: string): Draft {
  const value = toNumber(amount);
  return value === undefined ? undefined : { '@type': 'MonetaryAmount', value, currency };
}

function returnPolicy(data: FormData, url: Tidy): Draft {
  const finite = data.returnCategory === 'MerchantReturnFiniteReturnWindow';
  const accepted = data.returnCategory !== '' && data.returnCategory !== 'MerchantReturnNotPermitted';
  // The countries only mean something once there is a policy to apply to them.
  if (!data.returnCategory && !data.returnLink) return undefined;
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: data.returnCountries,
    returnPolicyCategory: enumValue(data.returnCategory),
    merchantReturnDays: finite ? toNumber(data.returnDays) : undefined,
    merchantReturnLink: url(data.returnLink),
    ...(accepted && {
      returnMethod: enumValues(data.returnMethods),
      refundType: enumValues(data.refundTypes),
      returnFees: enumValue(data.returnFees),
      returnShippingFeesAmount:
        data.returnFees === 'ReturnShippingFees'
          ? money(data.returnFeeAmount, data.returnFeeCurrency)
          : undefined,
      returnPolicyCountry: data.returnDestination,
    }),
  };
}

function servicePeriod(min: string, max: string): Draft {
  const minValue = toNumber(min);
  const maxValue = toNumber(max);
  if (minValue === undefined && maxValue === undefined) return undefined;
  return {
    '@type': 'ServicePeriod',
    // Google needs maxValue whenever minValue is given.
    duration: {
      '@type': 'QuantitativeValue',
      minValue,
      maxValue: maxValue ?? minValue,
      unitCode: 'DAY',
    },
  };
}

function shippingService(service: ShippingRow): Draft {
  const rate = money(service.rate, service.currency);
  const freeOver = toNumber(service.freeOver);
  const shared = {
    '@type': 'ShippingConditions',
    shippingDestination: service.countries.map((country) => ({
      '@type': 'DefinedRegion',
      addressCountry: country,
    })),
    transitTime: servicePeriod(service.transitMin, service.transitMax),
  };
  const orderValue = (range: Node) => ({
    '@type': 'MonetaryAmount',
    ...range,
    currency: service.currency,
  });

  // A free-delivery threshold needs one set of conditions either side of it.
  const conditions =
    freeOver === undefined || freeOver <= 0
      ? [{ ...shared, shippingRate: rate }]
      : [
          {
            ...shared,
            orderValue: orderValue({ minValue: 0, maxValue: Number((freeOver - 0.01).toFixed(2)) }),
            shippingRate: rate,
          },
          {
            ...shared,
            orderValue: orderValue({ minValue: freeOver }),
            shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: service.currency },
          },
        ];

  return {
    '@type': 'ShippingService',
    name: service.name,
    description: service.description,
    handlingTime: servicePeriod(service.handlingMin, service.handlingMax),
    shippingConditions: conditions,
  };
}

function memberProgram(data: FormData, url: Tidy): Draft {
  if (!data.loyaltyName.trim()) return undefined;
  return {
    '@type': 'MemberProgram',
    name: data.loyaltyName,
    description: data.loyaltyDescription,
    url: url(data.loyaltyUrl),
    hasTiers: data.loyaltyTiers
      .filter((tier) => tier.name.trim() && tier.benefits.length > 0)
      .map((tier) => ({
        '@type': 'MemberProgramTier',
        name: tier.name,
        url: url(tier.url),
        hasTierBenefit: enumValues(tier.benefits),
        hasTierRequirement: tier.requirement,
        membershipPointsEarned: {
          '@type': 'QuantitativeValue',
          value: tier.benefits.includes('TierBenefitLoyaltyPoints') ? toNumber(tier.points) : undefined,
        },
      })),
  };
}
