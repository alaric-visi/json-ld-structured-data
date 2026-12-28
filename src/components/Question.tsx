import { useId, useState, type ReactNode } from 'react';
import type { FormData, Row } from '../model';
import type { Option, OptionGroup } from '../options';
import {
  isGroupOption, type ChoicesField, type Field, type ListField, type RowsField, type SelectField,
  type TextField, type ToggleField,
} from '../questions';
import { formatProblem } from '../validate';

type Props<F> = {
  field: F;
  /** Element id, unique across the form. Checks use it to find the question. */
  id: string;
  value: unknown;
  data: FormData;
  onChange: (value: unknown) => void;
};

/** One question, drawn according to its kind. */
export function Question({ field, ...props }: Props<Field<any>>) {
  switch (field.kind) {
    case 'text': return <TextQuestion field={field} {...props} />;
    case 'select': return <SelectQuestion field={field} {...props} />;
    case 'toggle': return <ToggleQuestion field={field} {...props} />;
    case 'choices': return <ChoicesQuestion field={field} {...props} />;
    case 'list': return <ListQuestion field={field} {...props} />;
    case 'rows': return <RowsQuestion field={field} {...props} />;
  }
}

/** Lay out a set of questions, leaving out any that do not apply. */
export function Questions({ fields, values, data, prefix, onChange }: {
  fields: Field<any>[];
  values: Record<string, unknown>;
  data: FormData;
  prefix: string;
  onChange: (name: string, value: unknown) => void;
}) {
  return (
    <div className="questions">
      {fields.map((field) =>
        field.when && !field.when(data, values) ? null : (
          <Question
            key={field.name}
            field={field}
            id={prefix + field.name}
            value={values[field.name]}
            data={data}
            onChange={(value) => onChange(field.name, value)}
          />
        ),
      )}
    </div>
  );
}

const Property = ({ name }: { name?: string }) =>
  name ? <span className="property" title="schema.org property">{name}</span> : null;

function Frame({ field, id, problem, children }: {
  field: Field<any>;
  id: string;
  problem?: string;
  children: ReactNode;
}) {
  return (
    <div className={field.half ? 'question half' : 'question'}>
      <div className="label-row">
        <label htmlFor={id}>{field.label}</label>
        <Property name={field.property} />
      </div>
      {children}
      {problem ? <p className="problem" id={`${id}-note`}>{problem}</p>
        : field.hint ? <p className="hint" id={`${id}-note`}>{field.hint}</p> : null}
    </div>
  );
}

/** The same frame for questions made of several controls. */
function GroupFrame({ field, id, children }: { field: Field<any>; id: string; children: ReactNode }) {
  return (
    <fieldset className="question" id={id} tabIndex={-1}>
      <legend className="label-row">
        <span>{field.label}</span>
        <Property name={field.property} />
      </legend>
      {field.hint && <p className="hint">{field.hint}</p>}
      {children}
    </fieldset>
  );
}

const Suggestions = ({ id, values }: { id: string; values?: string[] }) =>
  values ? <datalist id={id}>{values.map((v) => <option key={v} value={v} />)}</datalist> : null;

const inputModes = { url: 'url', searchUrl: 'url', email: 'email', tel: 'tel', number: 'decimal', integer: 'numeric' } as const;
const inputModeFor = (format?: string) => inputModes[format as keyof typeof inputModes] ?? 'text';

function TextQuestion({ field, id, value, onChange }: Props<TextField<any>>) {
  const text = value as string;
  // Hold back until the answer is finished, so nobody is told off mid-word.
  const [finished, setFinished] = useState(text !== '');
  const listId = useId();
  const problem = finished && field.format ? formatProblem(field.format, text) : undefined;
  const shared = {
    id,
    value: text,
    placeholder: field.placeholder,
    'aria-invalid': problem ? true : undefined,
    'aria-describedby': problem || field.hint ? `${id}-note` : undefined,
    onFocus: () => setFinished(false),
    onBlur: () => setFinished(true),
  };
  return (
    <Frame field={field} id={id} problem={problem}>
      {field.multiline ? (
        <textarea rows={3} {...shared} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          type={field.time ? 'time' : 'text'}
          inputMode={inputModeFor(field.format)}
          spellCheck={field.format ? false : undefined}
          autoComplete="off"
          list={field.suggestions ? listId : undefined}
          {...shared}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <Suggestions id={listId} values={field.suggestions} />
    </Frame>
  );
}

const renderOption = (option: Option) => (
  <option key={option.value} value={option.value}>{option.label}</option>
);
const renderChoice = (choice: Option | OptionGroup) =>
  isGroupOption(choice)
    ? <optgroup key={choice.label} label={choice.label}>{choice.options.map(renderOption)}</optgroup>
    : renderOption(choice);

function SelectQuestion({ field, id, value, onChange }: Props<SelectField<any>>) {
  return (
    <Frame field={field} id={id}>
      <select
        id={id}
        value={value as string}
        aria-describedby={field.hint ? `${id}-note` : undefined}
        onChange={(e) => onChange(e.target.value)}
      >
        {field.empty && <option value="">{field.empty}</option>}
        {field.options.map(renderChoice)}
      </select>
    </Frame>
  );
}

function ToggleQuestion({ field, id, value, onChange }: Props<ToggleField<any>>) {
  return (
    <div className="question">
      <label className="toggle">
        <input id={id} type="checkbox" checked={value as boolean} onChange={(e) => onChange(e.target.checked)} />
        {field.label}
      </label>
    </div>
  );
}

function ChoicesQuestion({ field, id, value, onChange }: Props<ChoicesField<any>>) {
  const chosen = value as string[];
  const toggle = (option: string, on: boolean) =>
    // Rebuild from the options so answers keep a sensible order, such as Monday to Sunday.
    onChange(field.options.map((o) => o.value).filter((v) => (v === option ? on : chosen.includes(v))));
  return (
    <GroupFrame field={field} id={id}>
      <div className="choices">
        {field.options.map((option) => (
          <label key={option.value}>
            <input
              type="checkbox"
              checked={chosen.includes(option.value)}
              onChange={(e) => toggle(option.value, e.target.checked)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </GroupFrame>
  );
}

function ListQuestion({ field, id, value, onChange }: Props<ListField<any>>) {
  const items = value as string[];
  const [draft, setDraft] = useState('');
  const listId = useId();
  const problem = field.format && items.map((item) => formatProblem(field.format!, item)).find(Boolean);
  const labelFor = (item: string) => field.options?.find((o) => o.value === item)?.label ?? item;

  const add = (text: string) => {
    const added = text.split('\n').map((s) => s.trim()).filter(Boolean);
    const next = [...new Set([...items, ...added])];
    if (next.length > items.length) onChange(next);
    setDraft('');
  };

  return (
    <Frame field={field} id={id} problem={problem}>
      {items.length > 0 && (
        <ul className="chips">
          {items.map((item) => (
            <li key={item} className={field.format && formatProblem(field.format, item) ? 'chip bad' : 'chip'}>
              <span>{labelFor(item)}</span>
              <button type="button" aria-label={`Remove ${labelFor(item)}`} onClick={() => onChange(items.filter((i) => i !== item))}>
                <Cross />
              </button>
            </li>
          ))}
        </ul>
      )}
      {field.options ? (
        <select id={id} value="" onChange={(e) => add(e.target.value)}>
          <option value="">{items.length ? 'Add another' : 'Choose'}</option>
          {field.options.filter((o) => !items.includes(o.value)).map(renderOption)}
        </select>
      ) : (
        <div className="adder">
          <input
            id={id}
            type="text"
            inputMode={inputModeFor(field.format)}
            autoComplete="off"
            spellCheck={field.format ? false : undefined}
            list={field.suggestions ? listId : undefined}
            placeholder={field.placeholder}
            aria-describedby={problem || field.hint ? `${id}-note` : undefined}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => add(draft)}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text');
              if (!text.includes('\n')) return;
              e.preventDefault();
              add(text);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              add(draft);
            }}
          />
          <button type="button" className="quiet" disabled={!draft.trim()} onClick={() => add(draft)}>Add</button>
          <Suggestions id={listId} values={field.suggestions?.filter((s) => !items.includes(s))} />
        </div>
      )}
    </Frame>
  );
}

const newId = () => Math.random().toString(36).slice(2, 10);

function RowsQuestion({ field, id, value, data, onChange }: Props<RowsField<any>>) {
  const entries = value as Array<Row & Record<string, unknown>>;
  const nounTitle = field.noun[0].toUpperCase() + field.noun.slice(1);

  const add = () => {
    const entry = { ...field.blank, id: newId() };
    onChange([...entries, entry]);
    requestAnimationFrame(() => document.getElementById(`${id}-${entry.id}-${field.fields[0].name}`)?.focus());
  };

  return (
    <GroupFrame field={field} id={id}>
      {entries.map((entry, index) => {
        const title = (typeof entry.name === 'string' && entry.name) || `${nounTitle} ${index + 1}`;
        return (
          <div className="entry" key={entry.id}>
            <div className="entry-head">
              <h4>{title}</h4>
              <button type="button" className="quiet" aria-label={`Remove ${title}`} onClick={() => onChange(entries.filter((e) => e.id !== entry.id))}>
                Remove
              </button>
            </div>
            <Questions
              fields={field.fields}
              values={entry}
              data={data}
              prefix={`${id}-${entry.id}-`}
              onChange={(name, next) => onChange(entries.map((e) => (e.id === entry.id ? { ...e, [name]: next } : e)))}
            />
          </div>
        );
      })}
      <button type="button" className="add" onClick={add}>
        {entries.length ? `Add another ${field.noun}` : `Add ${/^[aeiou]/.test(field.noun) ? 'an' : 'a'} ${field.noun}`}
      </button>
    </GroupFrame>
  );
}

const Cross = () => (
  <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
    <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
