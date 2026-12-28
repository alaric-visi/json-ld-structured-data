import { isEmpty, type FormData, type Row } from './model';
import { isLocalBusiness } from './options';
import { sections, type Field } from './questions';
import { formatProblem, homepageUrl, toNumber } from './validate';

export type Check = {
  /** fix: wrong or left out of the schema. add: worth having, but optional. */
  level: 'fix' | 'add';
  message: string;
  sectionId: string;
  /** Element id of the question, so the app can take the user to it. */
  fieldId: string;
};

type Values = Record<string, unknown>;

/** Everything about the answers that needs attention, most important first. */
export function runChecks(data: FormData): Check[] {
  const checks: Check[] = [];
  const report = (level: Check['level'], fieldId: string, message: string) =>
    checks.push({ level, message, fieldId, sectionId: sectionOf(fieldId) });

  const started = !isEmpty({ ...data, orgType: '' });
  if (!started) return [];

  const home = homepageUrl(data.siteUrl);
  if (!data.siteUrl.trim()) {
    report('fix', 'siteUrl', 'Add your homepage address. Every part of the schema is identified by it.');
  } else if (home && new URL(home).pathname !== '/') {
    report('fix', 'siteUrl', 'Google only reads site names from the top of a domain, not from a folder.');
  }
  if (!data.siteName.trim()) report('fix', 'siteName', 'Add your website’s name, which Google needs for site names.');
  if (!data.orgName.trim()) report('fix', 'orgName', 'Add the organisation’s name.');

  for (const section of sections) {
    for (const group of section.groups) {
      if (group.when && !group.when(data)) continue;
      checkFields(group.fields, data, data, '', section.id, checks);
    }
  }

  data.openingHours.forEach((row) => {
    if (isEmpty(row)) return;
    const id = `openingHours-${row.id}`;
    if (row.days.length === 0 && !row.validFrom) report('fix', `${id}-days`, 'Choose the days these opening hours apply to.');
    if (!row.closed && !(row.opens && row.closes)) report('fix', `${id}-opens`, 'Add both an opening and a closing time.');
  });
  data.contactPoints.forEach((row) => {
    if (isEmpty(row)) return;
    const id = `contactPoints-${row.id}`;
    if (!row.telephone && !row.email && !row.url) report('fix', `${id}-telephone`, 'Add a phone number, email or page for this contact point.');
    const hours = [row.days.length > 0, row.opens !== '', row.closes !== ''];
    if (hours.includes(true) && hours.includes(false)) report('fix', `${id}-days`, 'Contact hours need days, a start time and an end time.');
  });
  data.people.forEach((row) => {
    if (row.name.trim() && row.roles.length === 0) report('fix', `people-${row.id}-roles`, `Choose how ${row.name.trim()} is connected to the organisation.`);
  });
  data.shipping.forEach((row) => {
    if (row.name.trim() && !row.currency.trim() && (row.rate || row.freeOver)) report('fix', `shipping-${row.id}-currency`, 'Add a currency for this delivery option.');
  });

  const min = toNumber(data.employeesMin);
  const max = toNumber(data.employeesMax);
  if (!data.employees && min !== undefined && max !== undefined && min > max) {
    report('fix', 'employeesMin', 'The smallest number of employees is larger than the biggest.');
  }
  if (Boolean(data.latitude) !== Boolean(data.longitude)) {
    report('fix', data.latitude ? 'longitude' : 'latitude', 'A map position needs both latitude and longitude.');
  }
  if (Math.abs(toNumber(data.latitude) ?? 0) > 90) report('fix', 'latitude', 'Latitude runs from -90 to 90.');
  if (Math.abs(toNumber(data.longitude) ?? 0) > 180) report('fix', 'longitude', 'Longitude runs from -180 to 180.');
  if (data.parentUrl && !data.parentName) report('fix', 'parentName', 'Add the parent organisation’s name.');

  if (Boolean(data.ratingValue) !== Boolean(data.ratingCount)) {
    report('fix', data.ratingValue ? 'ratingCount' : 'ratingValue', 'A rating needs both an average and a number of reviews.');
  }
  if ((toNumber(data.ratingValue) ?? 0) > (toNumber(data.ratingBest) ?? 5)) {
    report('fix', 'ratingValue', 'The average rating is higher than the maximum.');
  }

  if (data.returnCategory && data.returnCountries.length === 0) {
    report('fix', 'returnCountries', 'Add the countries your returns policy covers.');
  }
  if (!data.returnCategory && data.returnCountries.length > 0) {
    report('fix', 'returnCategory', 'Say whether you accept returns.');
  }
  if (data.returnCategory === 'MerchantReturnFiniteReturnWindow' && !data.returnDays) {
    report('fix', 'returnDays', 'Add how many days customers have to return items.');
  }
  if (data.returnFees === 'ReturnShippingFees' && data.returnCategory !== 'MerchantReturnNotPermitted' && data.returnCategory && !(data.returnFeeAmount && data.returnFeeCurrency)) {
    report('fix', 'returnFeeAmount', 'Add the return postage fee and its currency.');
  }
  if (data.loyaltyName) {
    if (!data.loyaltyDescription) report('fix', 'loyaltyDescription', 'Describe your loyalty scheme. Google requires it.');
    if (data.loyaltyTiers.every(isEmpty)) report('fix', 'loyaltyTiers', 'Add at least one membership level.');
  } else if (data.loyaltyDescription || data.loyaltyUrl || !data.loyaltyTiers.every(isEmpty)) {
    report('fix', 'loyaltyName', 'Name your loyalty scheme, or it will be left out.');
  }

  const local = isLocalBusiness(data.orgType);
  if (!data.street && !data.locality) {
    report(local ? 'fix' : 'add', 'street', local ? 'Add your address. Google requires one for local businesses.' : 'Add an address, if you publish one.');
  } else if (!data.country) {
    report('fix', 'country', 'Choose the country for your address.');
  }
  if (local && data.openingHours.length === 0) report('add', 'openingHours', 'Add your opening hours.');
  if (!data.logo) report('add', 'logo', 'Add your logo so Google can show it with your results.');
  if (!data.description) report('add', 'description', 'Describe what the organisation does.');
  if (!data.pageTitle) report('add', 'pageTitle', 'Add the homepage’s title.');
  if (!data.telephone && !data.email && data.contactPoints.length === 0) {
    report('add', 'telephone', 'Add a phone number or email address.');
  }
  const profileFields = sections.find((s) => s.id === 'profiles')!.groups.flatMap((g) => g.fields);
  if (profileFields.every((field) => isEmpty(data[field.name]))) {
    report('add', 'linkedin', 'Link at least one official profile, such as LinkedIn or Wikidata.');
  }

  return checks.sort((a, b) => Number(a.level === 'add') - Number(b.level === 'add'));
}

/** Check each visible answer's format, and that repeatable entries are complete. */
function checkFields(
  fields: Field<any>[], values: Values, data: FormData, prefix: string, sectionId: string, checks: Check[],
) {
  for (const field of fields) {
    if (field.when && !field.when(data, values)) continue;
    const value = values[field.name];
    const fieldId = prefix + field.name;
    const fix = (id: string, message: string) => checks.push({ level: 'fix', message, sectionId, fieldId: id });

    if ((field.kind === 'text' || field.kind === 'list') && field.format) {
      const { format } = field;
      const problem = [value as string | string[]].flat().map((v) => formatProblem(format, v)).find(Boolean);
      if (problem) fix(fieldId, `${field.label.replace(/\?$/, '')}: ${problem}`);
    }
    if (field.kind === 'rows') {
      for (const row of value as Array<Row & Values>) {
        const rowId = `${fieldId}-${row.id}-`;
        const untouched = Object.entries(row).every(
          ([key, v]) => key === 'id' || isEmpty(v) || sameValue(v, (field.blank as Row & Values)[key]),
        );
        if (untouched) continue;
        for (const need of field.needs) {
          if (!isEmpty(row[need])) continue;
          const label = field.fields.find((f) => f.name === need)?.label ?? need;
          fix(rowId + need, `Fill in “${label}” for this ${field.noun}.`);
        }
        checkFields(field.fields, row, data, rowId, sectionId, checks);
      }
    }
  }
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function sectionOf(fieldId: string): string {
  const name = fieldId.split('-')[0];
  const section = sections.find((s) => s.groups.some((g) => g.fields.some((f) => f.name === name)));
  return section?.id ?? sections[0].id;
}
