import type { FormData } from '../model';

/**
 * How numbers are written inside each country: its code, the digits dialled
 * first at home but not from abroad, and the shape of what is left. Only numbers
 * that fit are changed, so short codes and numbers from elsewhere are left alone.
 */
const plans: Record<string, [code: string, prefix: string, rest: RegExp]> = {
  GB: ['44', '0', /^[1-9]\d{8,9}$/],
  IE: ['353', '0', /^[1-9]\d{6,8}$/],
  FR: ['33', '0', /^[1-9]\d{8}$/],
  DE: ['49', '0', /^[1-9]\d{5,10}$/],
  NL: ['31', '0', /^[1-9]\d{8}$/],
  BE: ['32', '0', /^[1-9]\d{7,8}$/],
  CH: ['41', '0', /^[1-9]\d{8}$/],
  AT: ['43', '0', /^[1-9]\d{5,11}$/],
  SE: ['46', '0', /^[1-9]\d{6,8}$/],
  AU: ['61', '0', /^[2-8]\d{8}$/],
  NZ: ['64', '0', /^[2-9]\d{7,9}$/],
  ZA: ['27', '0', /^[1-9]\d{8}$/],
  // Nothing extra is dialled at home in these. Italy keeps its zero from abroad.
  IT: ['39', '', /^(0\d{5,10}|3\d{8,9}|800\d{6})$/],
  ES: ['34', '', /^[5-9]\d{8}$/],
  PT: ['351', '', /^[2-9]\d{8}$/],
  DK: ['45', '', /^[2-9]\d{7}$/],
  NO: ['47', '', /^[2-9]\d{7}$/],
  PL: ['48', '', /^[1-9]\d{8}$/],
  SG: ['65', '', /^[3689]\d{7}$/],
};
for (const island of ['JE', 'GG', 'IM']) plans[island] = plans.GB;
// The 1 is often left off.
const northAmerica = /^[2-9]\d{2}[2-9]\d{6}$/;

/** Write a national number with its country code, or return it untouched if that would be a guess. */
export function withCountryCode(number: string, country: string): string {
  const text = number.trim();
  if (!/^[\d\s()./-]+$/.test(text)) return number;
  const digits = text.replace(/\D/g, '');
  /** What follows the first few digits, keeping the spacing. */
  const after = (count: number) => {
    let seen = 0;
    const start = count === 0 ? 0 : [...text].findIndex((c) => /\d/.test(c) && ++seen === count) + 1;
    return text.slice(start).replace(/[()/]/g, ' ').replace(/^[\s.-]+/, '').replace(/\s+/g, ' ').trim();
  };
  if (country === 'US' || country === 'CA') {
    const skip = digits.length === 11 && digits.startsWith('1') ? 1 : 0;
    return northAmerica.test(digits.slice(skip)) ? `+1 ${after(skip)}` : number;
  }
  if (!Object.hasOwn(plans, country)) return number;
  const [code, prefix, rest] = plans[country];
  // 0044 is another way of writing +44.
  for (const start of [`00${code}`, prefix]) {
    if (digits.startsWith(start) && rest.test(digits.slice(start.length))) return `+${code} ${after(start.length)}`;
  }
  return number;
}

/** Add country codes to phone numbers, wherever an address says which country they are in. */
export function addCountryCodes(data: FormData): { data: FormData; codesAdded: number } {
  let codesAdded = 0;
  const add = (number: string, country: string) => {
    const full = withCountryCode(number, country);
    if (full !== number) codesAdded += 1;
    return full;
  };
  return {
    data: {
      ...data,
      telephone: add(data.telephone, data.country),
      faxNumber: add(data.faxNumber, data.country),
      locations: data.locations.map((site) => ({ ...site, telephone: add(site.telephone, site.country) })),
      contactPoints: data.contactPoints.map((contact) => {
        const { areaServed } = contact;
        // A team for customers abroad could have a number in either country.
        const country = data.country
          ? (areaServed.length === 0 || areaServed.includes(data.country) ? data.country : '')
          : (areaServed.length === 1 ? areaServed[0] : '');
        return { ...contact, telephone: add(contact.telephone, country) };
      }),
    },
    codesAdded,
  };
}
