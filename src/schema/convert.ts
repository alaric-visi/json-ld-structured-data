/** Turning single schema.org values, in the forms sites really use, into answers. */
import * as options from '../options';
import type { Option } from '../options';
import { isObject, listOf } from './parse';

export type Convert<T> = (value: unknown) => T | undefined;

export const asText: Convert<string> = (value) =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value).trim() || undefined
    : undefined;

/** Text, or the name of the thing given in its place. */
export const asName: Convert<string> = (value) =>
  asText(value) ?? (isObject(value) ? asText(listOf(value.name)[0]) : undefined);

export const asUrl: Convert<string> = (value) =>
  asText(value) ?? (isObject(value) ? asText(listOf(value.url ?? value.contentUrl)[0]) : undefined);

export const asEmail: Convert<string> = (value) => asText(value)?.replace(/^mailto:/i, '');

/** A number, alone or as a QuantitativeValue. */
export const asQuantity: Convert<string> = (value) =>
  (asText(value) ?? (isObject(value) ? asText(value.value) : undefined))?.replace(/\s*px$/i, '');

/** The questions ask for a day, so a time after it is dropped. */
export const asDate: Convert<string> = (value) => asText(value)?.replace(/^(\d{4}-\d{2}-\d{2})[T ].*$/, '$1');

/** One of a fixed set, with or without the vocabulary's address in front. */
export const asMember = (allowed: Option[]): Convert<string> => (value) => {
  const text = asText(value) ?? (isObject(value) ? asText(value['@id']) : undefined);
  const name = text?.replace(/^https?:.*[/#]/, '');
  return allowed.find((option) => option.value === name)?.value;
};

const dayNames = options.days.map((day) => day.value);
/** "Monday", an address ending in Monday, "Mon" or "Mo". */
export const asDay: Convert<string> = (value) => {
  const name = asText(value)?.replace(/^https?:.*[/#]/, '').toLowerCase() ?? '';
  return name.length < 2 ? undefined : dayNames.find((day) => day.toLowerCase().startsWith(name));
};

/** "9:00", "09:00:00" or "9am", as 09:00. */
export const asTime: Convert<string> = (value) => {
  const match = /^T?(\d{1,2})(?::?(\d{2}))?(?::\d{2})?(?:\.\d+)?\s*([ap]m)?(?:Z|[+-]\d{2}:?\d{2})?$/i.exec(asText(value) ?? '');
  if (!match) return undefined;
  const [, hourText, minutes = '00', half] = match;
  let hour = Number(hourText);
  if (half) hour = (hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
  // A time field cannot hold 24:00. Google asks for 23:59 instead.
  if (hour === 24 && minutes === '00') return '23:59';
  return hour < 24 && Number(minutes) < 60 ? `${String(hour).padStart(2, '0')}:${minutes}` : undefined;
};

export type Hours = { days: string[]; opens: string; closes: string };

/** The older one-line form: "Mo-Fr 09:00-12:30, 13:30-17:00" or "Mo,We 10:00-16:00". */
export const asHoursLine: Convert<Hours[]> = (value) => {
  const match = /^([a-z][a-z,\s-]*?)\s+(\d.*)$/i.exec(asText(value) ?? '');
  if (!match) return undefined;
  const days = new Set<string>();
  for (const part of match[1].replace(/\s*-\s*/g, '-').split(/[\s,]+/).filter(Boolean)) {
    const ends = part.split('-').map((name) => dayNames.indexOf(asDay(name.trim()) ?? ''));
    if (ends.includes(-1) || ends.length > 2) return undefined;
    const [from, to = from] = ends;
    // A range may run over the weekend, as in Sa-Mo.
    for (let i = from; ; i = (i + 1) % 7) {
      days.add(dayNames[i]);
      if (i === to) break;
    }
  }
  const hours = match[2].split(',').map((range) => range.split('-').map((time) => asTime(time.trim())));
  if (hours.some((range) => range.length !== 2 || range.includes(undefined))) return undefined;
  return hours.map(([opens, closes]) => ({
    days: dayNames.filter((day) => days.has(day)), opens: opens!, closes: closes!,
  }));
};

const countryAliases: Record<string, string> = {
  uk: 'GB', gbr: 'GB', 'great britain': 'GB', uae: 'AE', 'south korea': 'KR', 'czech republic': 'CZ',
  usa: 'US', 'united states of america': 'US', irl: 'IE', 'republic of ireland': 'IE', aus: 'AU', can: 'CA',
  deu: 'DE', fra: 'FR', esp: 'ES', ita: 'IT', nld: 'NL', 'the netherlands': 'NL', holland: 'NL',
};
/** A country's two-letter code, from the code or a name. */
export const asCountry: Convert<string> = (value) => {
  const name = asName(value)?.toLowerCase();
  if (!name) return undefined;
  const country = options.countries.find((c) => c.value.toLowerCase() === name || c.label.toLowerCase() === name);
  return country?.value ?? countryAliases[name];
};

const languageNames = new Intl.DisplayNames(['en-GB'], { type: 'language' });
const languageCodes = new Map(
  [...options.languageTags, ...'ru el hu cs ro bg hr sr sk sl lt lv et is mt fa he th vi id ms ta te gu mr sw'.split(' ')]
    .map((code) => [languageNames.of(code)?.toLowerCase(), code]),
);
/** The country an address is in. England is in the UK, although serving England is not serving the UK. */
export const asAddressCountry: Convert<string> = (value) =>
  asCountry(value) ?? (/^(england|scotland|wales|northern ireland)$/i.test(asName(value) ?? '') ? 'GB' : undefined);

/** A place's name, or its address if that is all there is. */
export const asPlace: Convert<string> = (value) => {
  if (asName(value) || !isObject(value)) return asName(value);
  const address = isObject(value.address) ? value.address : value;
  return asText(value.address)
    ?? (['addressLocality', 'addressRegion', 'addressCountry'].map((key) => asName(address[key])).filter(Boolean).join(', ') || undefined);
};

/** A language's code, from the code or its English name. */
export const asLanguage: Convert<string> = (value) => {
  const candidates = isObject(value) ? [value.alternateName, value.identifier, value.name] : [value];
  for (const text of candidates.map(asText)) {
    if (text && /^[a-z]{2,3}([-_][a-z\d]{2,8})*$/i.test(text)) return text.replaceAll('_', '-');
    const code = languageCodes.get(text?.toLowerCase());
    if (code) return code;
  }
  return undefined;
};
