import { useEffect, useMemo, useRef, useState } from 'react';
import { runChecks, type Check } from './checks';
import { AnswersMenu } from './components/AnswersMenu';
import { Chevron } from './components/Chevron';
import { ImportDialog } from './components/ImportDialog';
import { Questions } from './components/Question';
import { SchemaPanel, type Tab } from './components/SchemaPanel';
import { downloadFile } from './download';
import { exampleForm } from './example';
import { blankForm, isEmpty, type FormData } from './model';
import { sections, type Group } from './questions';
import { answersFile, isBlank, keepEarlier, readAnswersFile, restoreEarlier, restoreForm } from './saved';
import { buildSchema } from './schema/build';

const STORAGE_KEY = 'homepage-schema-builder';
const EARLIER_KEY = 'homepage-schema-builder-earlier';

function load(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full disk: the app still works, answers just won't be kept.
  }
}

const isAnswered = (data: FormData, name: string) =>
  name === 'orgType' ? data.orgType !== blankForm.orgType : !isEmpty(data[name as keyof FormData]);

const answersIn = (data: FormData, group: Group) =>
  group.when && !group.when(data)
    ? 0
    : group.fields.filter((f) => (!f.when || f.when(data, data)) && isAnswered(data, f.name)).length;

export function App() {
  const [data, setData] = useState(() => restoreForm(load(STORAGE_KEY)));
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState<Tab>('schema');
  const [showing, setShowing] = useState<'form' | 'schema'>('form');
  // Replacing every answer remounts the questions. What was replaced is kept.
  const [edition, setEdition] = useState(0);
  const [earlier, setEarlier] = useState(() => restoreEarlier(load(EARLIER_KEY)));
  const [notice, setNotice] = useState<{ message: string; before?: FormData } | null>(null);
  const [importing, setImporting] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const formPane = useRef<HTMLElement>(null);

  const json = useMemo(() => JSON.stringify(buildSchema(data), null, 2), [data]);
  const checks = useMemo(() => runChecks(data), [data]);
  const section = sections[step];
  const next = sections[step + 1];
  const answered = section.groups.reduce((total, group) => total + answersIn(data, group), 0);

  useEffect(() => store(STORAGE_KEY, data), [data]);
  useEffect(() => store(EARLIER_KEY, earlier), [earlier]);

  useEffect(() => {
    if (!target) return;
    const element = document.getElementById(target);
    const group = element?.closest('details');
    if (group) group.open = true;
    element?.scrollIntoView({ block: 'center' });
    element?.focus({ preventScroll: true });
    setTarget(null);
  }, [target]);

  // On narrow screens the section list is a strip that scrolls sideways.
  useEffect(() => {
    document.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [step]);

  const goTo = (index: number) => {
    setStep(index);
    setNotice(null);
    formPane.current?.scrollTo({ top: 0 });
    formPane.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  };

  const replaceAll = (replacement: FormData, message: string) => {
    setEarlier(keepEarlier(earlier, data, replacement, Date.now()));
    setData(replacement);
    setEdition((n) => n + 1);
    goTo(0);
    setNotice({ message, before: data });
  };

  const save = () => {
    const { name, text } = answersFile(data);
    downloadFile(name, text);
    setNotice({ message: 'Answers saved to a file.' });
  };

  const open = async (file: File) => {
    const result = readAnswersFile(await file.text().catch(() => ''));
    if ('problem' in result) setNotice({ message: result.problem });
    else replaceAll(result.data, 'Answers opened.');
  };

  const visit = (check: Check) => {
    setShowing('form');
    setStep(sections.findIndex((s) => s.id === check.sectionId));
    setTarget(check.fieldId);
  };

  return (
    <div className={`app showing-${showing}`}>
      <header>
        <h1>Homepage schema builder</h1>
        <div className="header-actions">
          <span className="undo" role="status">
            {notice && `${notice.message} `}
            {notice?.before && (
              <button type="button" className="link" onClick={() => replaceAll(notice.before!, 'Earlier answers restored.')}>Undo</button>
            )}
          </span>
          <button type="button" className="quiet" onClick={() => replaceAll(exampleForm, 'Example loaded.')}>Load example</button>
          <AnswersMenu
            blank={isBlank(data)}
            earlier={earlier}
            onSave={save}
            onOpen={open}
            onImport={() => setImporting(true)}
            onRestore={(e) => replaceAll(e.data, 'Earlier answers restored.')}
            onClear={() => replaceAll(blankForm, 'Answers cleared.')}
          />
        </div>
      </header>

      <nav aria-label="Sections">
        <ol>
          {sections.map((s, index) => {
            const count = s.groups.reduce((total, group) => total + answersIn(data, group), 0);
            const fixes = checks.some((c) => c.sectionId === s.id && c.level === 'fix');
            return (
              <li key={s.id}>
                <button type="button" aria-current={index === step ? 'step' : undefined} onClick={() => goTo(index)}>
                  <span className="number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <span className="title">{s.title}</span>
                  {count > 0 && (
                    <span className={fixes ? 'count fix' : 'count'}>
                      {count}
                      <span className="visually-hidden"> answered{fixes ? ', needs fixing' : ''}</span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <main ref={formPane}>
        <div className="section" key={`${section.id}-${edition}`}>
          <h2 tabIndex={-1}>
            {/* The bright part of the underline marks how far through the sections this one is. */}
            <span style={{ '--at': step / (sections.length - 1) } as React.CSSProperties}>{section.title}</span>
          </h2>
          <p className="intro">{section.intro}{step === 0 && ' Every question is optional, and your answers stay in this browser.'}</p>
          {step === 0 && isBlank(data) && (
            <p className="intro">
              Does your site already have schema?{' '}
              <button type="button" className="link" onClick={() => setImporting(true)}>Import it</button>{' '}
              to fill in the answers.
            </p>
          )}

          {section.groups.map((group) =>
            group.when && !group.when(data) ? null : (
              <QuestionGroup key={group.title} group={group} startOpen={!group.extra || answersIn(data, group) > 0}>
                <Questions
                  fields={group.fields}
                  values={data}
                  data={data}
                  prefix=""
                  onChange={(name, value) => setData((current) => ({ ...current, [name]: value }))}
                />
              </QuestionGroup>
            ),
          )}

          <div className="steps">
            {step > 0 && <button type="button" className="quiet" onClick={() => goTo(step - 1)}>Back</button>}
            {next ? (
              <button type="button" className="primary" onClick={() => goTo(step + 1)}>
                {answered ? `Next: ${next.title}` : `Skip to ${next.title}`}
              </button>
            ) : (
              <button type="button" className="primary" onClick={() => { setTab('checks'); setShowing('schema'); }}>Check my schema</button>
            )}
          </div>
        </div>
      </main>

      <SchemaPanel json={json} checks={checks} tab={tab} onTab={setTab} onVisit={visit} />

      <div className="switcher" role="group" aria-label="Show">
        <button type="button" aria-pressed={showing === 'form'} onClick={() => setShowing('form')}>Questions</button>
        <button type="button" aria-pressed={showing === 'schema'} onClick={() => setShowing('schema')}>Schema</button>
      </div>

      {importing && (
        <ImportDialog
          replacing={!isBlank(data)}
          onImport={({ data: imported, codesAdded }) =>
            replaceAll(imported, codesAdded > 0 ? 'Schema imported. Country codes added to phone numbers.' : 'Schema imported.')}
          onClose={() => {
            setImporting(false);
            // The link that opened it goes once there are answers, and focus with it.
            if (document.activeElement === document.body) formPane.current?.querySelector<HTMLElement>('h2')?.focus();
          }}
        />
      )}
    </div>
  );
}

function QuestionGroup({ group, startOpen, children }: { group: Group; startOpen: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  const intro = group.intro && <p className="hint">{group.intro}</p>;
  if (!group.extra) {
    return <section className="group"><h3>{group.title}</h3>{intro}{children}</section>;
  }
  return (
    <details className="group" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><h3>{group.title}</h3><Chevron /></summary>
      {intro}
      {children}
    </details>
  );
}
