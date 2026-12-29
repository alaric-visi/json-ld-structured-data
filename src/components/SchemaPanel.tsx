import { useEffect, useMemo, useRef, useState } from 'react';
import type { Check } from '../checks';
import { downloadFile } from '../download';
import { newLines } from '../lineDiff';
import type { Platform } from '../install';
import { toScriptTag } from '../schema/json';
import { Install } from './Install';

export type Tab = 'schema' | 'checks' | 'install';

export function SchemaPanel({ json, checks, tab, onTab, onVisit }: {
  json: string;
  checks: Check[];
  tab: Tab;
  onTab: (tab: Tab) => void;
  onVisit: (check: Check) => void;
}) {
  const [asTag, setAsTag] = useState(true);
  const [platform, setPlatform] = useState<Platform>('wordpress');
  const [notice, setNotice] = useState('');
  const output = asTag ? toScriptTag(json) : json;
  const fixes = checks.filter((check) => check.level === 'fix').length;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Copied');
    } catch {
      setNotice('Copying was blocked. Copy the code by hand from the Schema tab.');
    }
  };

  const download = () => downloadFile(asTag ? 'homepage-schema.html' : 'homepage-schema.json', output);

  return (
    <section className="panel" aria-label="Generated schema">
      <div className="panel-bar">
        <div className="tabs" role="group" aria-label="Show">
          <button type="button" aria-pressed={tab === 'schema'} onClick={() => onTab('schema')}>Schema</button>
          <button type="button" aria-pressed={tab === 'checks'} onClick={() => onTab('checks')}>
            Checks
            {checks.length > 0 && <span className={fixes ? 'badge fix' : 'badge'}>{fixes || checks.length}</span>}
          </button>
          <button type="button" aria-pressed={tab === 'install'} onClick={() => onTab('install')}>Add to site</button>
        </div>
        {/* Each platform needs its own version, which the instructions copy. */}
        {tab !== 'install' && (
          <div className="panel-actions">
            <button type="button" onClick={download}>Download</button>
            <button type="button" className="primary" onClick={() => copy(output)}>Copy</button>
          </div>
        )}
      </div>

      <p className="notice" role="status">{notice}</p>

      {tab === 'schema' && <Code text={output} />}
      {tab === 'checks' && <Checks checks={checks} onVisit={onVisit} />}
      {tab === 'install' && (
        <Install
          json={json}
          fixes={fixes}
          platform={platform}
          onPlatform={setPlatform}
          onCopy={copy}
          onChecks={() => onTab('checks')}
        />
      )}

      {tab !== 'install' && <div className="panel-foot">
        <label className="toggle">
          <input type="checkbox" checked={asTag} onChange={(e) => setAsTag(e.target.checked)} />
          Include script tag
        </label>
        <span>
          Test it with{' '}
          <a href="https://search.google.com/test/rich-results" target="_blank" rel="noreferrer">Google</a> or{' '}
          <a href="https://validator.schema.org/" target="_blank" rel="noreferrer">Schema.org</a>
        </span>
      </div>}
    </section>
  );
}

/** The schema, with whatever the last answer changed picked out and scrolled to. */
function Code({ text }: { text: string }) {
  const [view, setView] = useState({ text, changed: new Set<number>(), revision: 0 });
  if (view.text !== text) {
    setView({ text, changed: newLines(view.text, text), revision: view.revision + 1 });
  }

  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    const line = box?.querySelector<HTMLElement>('.changed');
    if (!box || !line) return;
    const top = line.offsetTop;
    if (top < box.scrollTop + 24 || top > box.scrollTop + box.clientHeight - 72) {
      box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3) });
    }
  }, [view.revision]);

  const lines = useMemo(() => view.text.split('\n'), [view.text]);
  return (
    <div className="code" ref={scroller} tabIndex={0} role="region" aria-label="JSON-LD code">
      <pre>
        {lines.map((line, index) => {
          const changed = view.changed.has(index);
          const indent = line.length - line.trimStart().length;
          return (
            <code
              // A fresh key restarts the highlight each time the line changes.
              key={changed ? `${index}-${view.revision}` : index}
              className={changed ? 'changed' : undefined}
              style={{ paddingInlineStart: `calc(${indent + 2}ch + 20px)` }}
            >
              <span className="indent">{line.slice(0, indent)}</span>
              <Tokens line={line.slice(indent)} />
              {'\n'}
            </code>
          );
        })}
      </pre>
    </div>
  );
}

const tokenPattern = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?|true|false)/g;

function Tokens({ line }: { line: string }) {
  if (line.startsWith('<')) return <span className="t-tag">{line}</span>;
  const parts = [];
  let end = 0;
  for (const match of line.matchAll(tokenPattern)) {
    const [, text, colon, literal] = match;
    if (match.index > end) parts.push(line.slice(end, match.index));
    const kind = literal ? 't-literal' : colon ? (text.startsWith('"@') ? 't-keyword' : 't-key') : 't-string';
    parts.push(<span key={match.index} className={kind}>{literal ?? text}</span>);
    if (colon) parts.push(colon);
    end = match.index + match[0].length;
  }
  parts.push(line.slice(end));
  return <>{parts}</>;
}

function Checks({ checks, onVisit }: { checks: Check[]; onVisit: (check: Check) => void }) {
  const list = (level: Check['level'], title: string) => {
    const items = checks.filter((check) => check.level === level);
    if (items.length === 0) return null;
    return (
      <>
        <h2>{title}</h2>
        <ul>
          {items.map((check) => (
            <li key={check.fieldId + check.message}>
              <button type="button" onClick={() => onVisit(check)}>{check.message}</button>
            </li>
          ))}
        </ul>
      </>
    );
  };
  return (
    <div className="checks">
      {list('fix', 'Needs fixing')}
      {list('add', 'Worth adding')}
      {checks.length === 0 && (
        <p>Nothing to fix so far. Checks appear here as you answer. Once your schema is live, test the page with Google’s Rich Results Test.</p>
      )}
    </div>
  );
}
