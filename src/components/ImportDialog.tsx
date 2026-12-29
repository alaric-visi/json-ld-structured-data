import { useEffect, useId, useRef, useState } from 'react';
import { readSchema, type Imported } from '../schema/read';

/** Paste schema in, then see what had nowhere to go. */
export function ImportDialog({ replacing, onImport, onClose }: {
  replacing: boolean;
  onImport: (imported: Imported) => void;
  onClose: () => void;
}) {
  const [problem, setProblem] = useState('');
  const [imported, setImported] = useState<Imported | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = readSchema(field.current!.value);
    if ('problem' in result) {
      setProblem(result.problem);
      field.current!.focus();
      return;
    }
    onImport(result);
    if (result.leftOut.length > 0) setImported(result);
    else dialog.current!.close();
  };

  return (
    <dialog ref={dialog} aria-labelledby={`${id}-title`} onClose={onClose}>
      {imported ? <Result id={id} imported={imported} onDone={() => dialog.current!.close()} /> : (
        <form onSubmit={submit}>
          <h2 id={`${id}-title`}>Import existing schema</h2>
          <p id={`${id}-hint`}>
            Open your homepage, choose View page source, then copy everything and paste it here. The schema is
            picked out for you. Nothing you paste leaves this browser.
          </p>
          <label htmlFor={`${id}-text`}>Page source or schema</label>
          <textarea
            ref={field}
            id={`${id}-text`}
            autoFocus
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            placeholder={'<script type="application/ld+json">'}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${id}-problem` : `${id}-hint`}
            onChange={() => setProblem('')}
          />
          <p className="problem" id={`${id}-problem`} role="alert">{problem}</p>
          <div className="dialog-foot">
            {replacing && <p className="hint">This replaces your current answers. You can undo it.</p>}
            <button type="button" className="quiet" onClick={() => dialog.current!.close()}>Cancel</button>
            <button type="submit" className="primary">Import</button>
          </div>
        </form>
      )}
    </dialog>
  );
}

function Result({ id, imported: { answers, codesAdded, leftOut }, onDone }: { id: string; imported: Imported; onDone: () => void }) {
  const [copied, setCopied] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(leftOut.map(({ path, value }) => `${path}: ${value}`).join('\n'));
      setCopied('Copied.');
    } catch {
      setCopied('Copying was blocked. Select the list and copy it by hand.');
    }
  };

  return (
    <div>
      <h2 id={`${id}-title`} ref={title} tabIndex={-1}>Schema imported</h2>
      <p>
        {answers === 1 ? '1 answer' : `${answers} answers`} filled in{codesAdded > 0 && ', with country codes added to phone numbers'}. The parts below couldn’t be carried over, because
        no question covers them or the value doesn’t fit. They won’t be in your new schema.
      </p>
      <dl tabIndex={0} aria-label="Not carried over">
        {leftOut.map(({ path, value }) => (
          <div key={path}><dt>{path}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <div className="dialog-foot">
        <p className="hint" role="status">{copied}</p>
        <button type="button" className="quiet" onClick={copy}>Copy list</button>
        <button type="button" className="primary" onClick={onDone}>Done</button>
      </div>
    </div>
  );
}
