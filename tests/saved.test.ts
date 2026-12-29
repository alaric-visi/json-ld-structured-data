import { describe, expect, it } from 'vitest';
import { runChecks } from '../src/checks';
import { exampleForm } from '../src/example';
import { blankForm, type FormData } from '../src/model';
import { sections } from '../src/questions';
import { answersFile, isBlank, keepEarlier, readAnswersFile, restoreEarlier, restoreForm, type Earlier } from '../src/saved';
import { buildSchema } from '../src/schema/build';
import { toScriptTag } from '../src/schema/json';

const named = (orgName: string): FormData => ({ ...blankForm, orgName });
const names = (earlier: Earlier[]) => earlier.map((e) => e.data.orgName);

describe('restoring answers', () => {
  it('has a question for every answer, so none is dropped', () => {
    const asked = sections.flatMap((s) => s.groups.flatMap((g) => g.fields.map((f) => f.name)));
    expect(new Set(asked)).toEqual(new Set(Object.keys(blankForm)));
  });

  it('keeps every answer in the example', () => {
    expect(restoreForm(JSON.parse(JSON.stringify(exampleForm)))).toEqual(exampleForm);
  });

  it('drops damaged entries and choices that are not on offer', () => {
    const restored = restoreForm({
      orgType: 'Nonsense', country: 'GB', awards: ['A', 'A', 7, null], returnMethods: ['Nonsense'],
      openingHours: [null, 'x', { id: 'a', days: 'Monday', opens: 9 }, { id: 'a', days: ['Monday', 'Funday'], closed: true }],
    });
    expect(restored).toMatchObject({ orgType: 'Organization', country: 'GB', awards: ['A'], returnMethods: [] });
    expect(restored.openingHours).toMatchObject([{ days: [], opens: '' }, { days: ['Monday'], closed: true }]);
    expect(new Set(restored.openingHours.map((r) => r.id)).size).toBe(2);
  });

  it('never lets a damaged answer break the schema or the checks', () => {
    for (const junk of [null, 7, 'x', true, {}, [null], [[]], [{}], [{ id: 3, name: {} }]]) {
      const data = restoreForm(Object.fromEntries(Object.keys(blankForm).map((key) => [key, junk])));
      expect(() => { buildSchema(data); runChecks(data); }).not.toThrow();
    }
  });
});

describe('answer files', () => {
  it('open exactly as they were saved', () => {
    expect(readAnswersFile(answersFile(exampleForm).text)).toEqual({ data: exampleForm });
  });

  it('are named after the organisation', () => {
    expect(answersFile(named('Café Zoë & Sons')).name).toBe('cafe-zoe-sons-answers.json');
    expect(answersFile(blankForm).name).toBe('homepage-answers.json');
  });

  it('are told apart from the finished schema and from other files', () => {
    const json = JSON.stringify(buildSchema(exampleForm));
    for (const text of [json, toScriptTag(json)]) {
      expect(readAnswersFile(text)).toEqual({ problem: expect.stringContaining('finished schema') });
    }
    for (const text of ['', 'hello', '[]', 'null', '{"orgName":"A"}']) {
      expect(readAnswersFile(text)).toEqual({ problem: expect.stringContaining('doesn’t contain') });
    }
  });
});

describe('earlier answers', () => {
  it('survive the example being loaded, changed and cleared', () => {
    let earlier = keepEarlier([], named('Mine'), exampleForm, 1);
    earlier = keepEarlier(earlier, { ...exampleForm, slogan: 'Changed' }, blankForm, 2);
    expect(names(earlier)).toEqual(['Tidewater Home', 'Mine']);
  });

  it('leave out blank forms and the untouched example', () => {
    expect(keepEarlier([], blankForm, exampleForm, 1)).toEqual([]);
    expect(keepEarlier([], restoreForm(exampleForm), blankForm, 1)).toEqual([]);
    expect(isBlank(restoreForm({}))).toBe(true);
  });

  it('swap places with the current answers when brought back', () => {
    const earlier = keepEarlier([], named('Mine'), blankForm, 1);
    expect(names(keepEarlier(earlier, named('New'), earlier[0].data, 2))).toEqual(['New']);
  });

  it('are limited to the latest five', () => {
    let earlier: Earlier[] = [];
    for (let n = 1; n <= 7; n++) earlier = keepEarlier(earlier, named(`${n}`), blankForm, n);
    expect(names(earlier)).toEqual(['7', '6', '5', '4', '3']);
  });

  it('are restored from storage, skipping anything damaged', () => {
    const stored = [{ replacedAt: 1, data: named('A') }, null, { data: {} }, { replacedAt: 'x', data: {} }];
    expect(names(restoreEarlier(stored))).toEqual(['A']);
    expect(restoreEarlier('nope')).toEqual([]);
  });
});
