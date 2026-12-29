/**
 * Answers kept outside the page: in this browser's storage, and in files that
 * people save and open. Neither is trusted to have the right shape.
 */
import { exampleForm } from './example';
import { blankForm, type FormData, type Row } from './model';
import { isGroupOption, sections, type Field } from './questions';

type Values = Record<string, unknown>;

const isObject = (value: unknown): value is Values =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const stringsIn = (value: unknown) =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string'))] : [];

export const newId = () => Math.random().toString(36).slice(2, 10);

const allFields = sections.flatMap((s) => s.groups.flatMap((g) => g.fields));

/** Rebuild saved answers, ignoring anything that could not be an answer to its question. */
export function restoreForm(saved: unknown): FormData {
  return isObject(saved) ? (restoreFields(allFields, blankForm, saved) as FormData) : blankForm;
}

function restoreFields(fields: Field<any>[], blank: Values, saved: Values): Values {
  const restored = { ...blank };
  for (const field of fields) {
    restored[field.name] = restoreAnswer(field, blank[field.name], saved[field.name]);
  }
  return restored;
}

function restoreAnswer(field: Field<any>, blank: unknown, saved: unknown): unknown {
  switch (field.kind) {
    case 'text':
      return typeof saved === 'string' ? saved : blank;
    case 'toggle':
      return typeof saved === 'boolean' ? saved : blank;
    case 'select': {
      const options = field.options.flatMap((o) => (isGroupOption(o) ? o.options : [o]));
      return options.some((o) => o.value === saved) ? saved : blank;
    }
    case 'choices':
    case 'list':
      if (!Array.isArray(saved)) return blank;
      return stringsIn(saved).filter((v) => !field.options || field.options.some((o) => o.value === v));
    case 'rows': {
      if (!Array.isArray(saved)) return blank;
      const used = new Set<string>();
      return saved.filter(isObject).map((row): Row => {
        const id = typeof row.id === 'string' && row.id && !used.has(row.id) ? row.id : newId();
        used.add(id);
        return { ...restoreFields(field.fields, field.blank, row), id };
      });
    }
  }
}

/* Files */

const FILE_TYPE = 'homepage-schema-builder-answers';

export function answersFile(data: FormData): { name: string; text: string } {
  const slug = (data.orgName || data.siteName)
    .normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return {
    name: `${slug || 'homepage'}-answers.json`,
    text: JSON.stringify({ type: FILE_TYPE, version: 1, answers: data }, null, 2),
  };
}

export function readAnswersFile(text: string): { data: FormData } | { problem: string } {
  // The other file this app makes is easily picked by mistake.
  const isSchema = { problem: 'That file is the finished schema, not saved answers. To use it, choose Import existing schema and paste it in.' };
  if (text.trimStart().startsWith('<script')) return isSchema;
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    file = null;
  }
  if (isObject(file) && file.type === FILE_TYPE && isObject(file.answers)) {
    return { data: restoreForm(file.answers) };
  }
  if (isObject(file) && '@context' in file) return isSchema;
  return { problem: 'That file doesn’t contain saved answers.' };
}

/* Earlier answers: what was there before an example, a file or a fresh start replaced it. */

export type Earlier = { replacedAt: number; data: FormData };

const EARLIER_LIMIT = 5;

// Restoring first puts every answer in the same order, so equal answers compare equal.
const fingerprint = (data: FormData) => JSON.stringify(restoreForm(data));
const same = (a: FormData, b: FormData) => fingerprint(a) === fingerprint(b);

export const isBlank = (data: FormData) => same(data, blankForm);

/** The earlier answers, newest first, once `current` has been replaced by `next`. */
export function keepEarlier(earlier: Earlier[], current: FormData, next: FormData, now: number): Earlier[] {
  const others = earlier.filter((e) => !same(e.data, current) && !same(e.data, next));
  const worthKeeping = !isBlank(current) && !same(current, exampleForm) && !same(current, next);
  return (worthKeeping ? [{ replacedAt: now, data: current }, ...others] : others).slice(0, EARLIER_LIMIT);
}

export function restoreEarlier(saved: unknown): Earlier[] {
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((e): e is Values => isObject(e) && Number.isFinite(e.replacedAt) && isObject(e.data))
    .map((e) => ({ replacedAt: e.replacedAt as number, data: restoreForm(e.data) }))
    .slice(0, EARLIER_LIMIT);
}
