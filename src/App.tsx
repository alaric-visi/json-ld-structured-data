import { useEffect, useMemo, useRef, useState } from 'react';
import { runChecks, type Check } from './checks';
import { Questions } from './components/Question';
import { SchemaPanel, type Tab } from './components/SchemaPanel';
import { exampleForm } from './example';
import { blankForm, isEmpty, restoreForm, type FormData } from './model';
import { sections, type Group } from './questions';
import { buildSchema } from './schema/build';

const STORAGE_KEY = 'homepage-schema-builder';

function loadSaved(): FormData {
  try {
    return restoreForm(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return blankForm;
  }
}

const isAnswered = (data: FormData, name: string) =>
  name === 'orgType' ? data.orgType !== blankForm.orgType : !isEmpty(data[name as keyof FormData]);

const answersIn = (data: FormData, group: Group) =>
  group.when && !group.when(data)
    ? 0
    : group.fields.filter((f) => (!f.when || f.when(data, data)) && isAnswered(data, f.name)).length;

export function App() {
  const [data, setData] = useState(loadSaved);
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState<Tab>('schema');
  const [showing, setShowing] = useState<'form' | 'schema'>('form');
  // Replacing every answer remounts the questions, and can be undone.
  const [edition, setEdition] = useState(0);
  const [undo, setUndo] = useState<{ message: string; data: FormData } | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const formPane = useRef<HTMLElement>(null);

  const json = useMemo(() => JSON.stringify(buildSchema(data), null, 2), [data]);
  const checks = useMemo(() => runChecks(data), [data]);
  const section = sections[step];
  const next = sections[step + 1];
  const answered = section.groups.reduce((total, group) => total + answersIn(data, group), 0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Private browsing or a full disk: the app still works, answers just won't be kept.
    }
  }, [data]);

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
    formPane.current?.scrollTo({ top: 0 });
    formPane.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  };

  const replaceAll = (replacement: FormData, message: string) => {
    setUndo({ message, data });
    setData(replacement);
    setEdition((n) => n + 1);
    goTo(0);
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
          {undo ? (
            <span className="undo" role="status">
              {undo.message}{' '}
              <button type="button" className="link" onClick={() => { setData(undo.data); setEdition((n) => n + 1); setUndo(null); }}>Undo</button>
            </span>
          ) : null}
          <button type="button" className="quiet" onClick={() => replaceAll(exampleForm, 'Example loaded.')}>Load example</button>
          <button type="button" className="quiet" onClick={() => replaceAll(blankForm, 'Answers cleared.')}>Start over</button>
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

          {section.groups.map((group) =>
            group.when && !group.when(data) ? null : (
              <QuestionGroup key={group.title} group={group} startOpen={!group.extra || answersIn(data, group) > 0}>
                <Questions
                  fields={group.fields}
                  values={data}
                  data={data}
                  prefix=""
                  onChange={(name, value) => {
                    setUndo(null);
                    setData((current) => ({ ...current, [name]: value }));
                  }}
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

const Chevron = () => (
  <svg className="chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
