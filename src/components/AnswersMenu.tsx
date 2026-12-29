import { useEffect, useId, useRef, useState } from 'react';
import type { FormData } from '../model';
import type { Earlier } from '../saved';
import { Chevron } from './Chevron';

const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const nameOf = (data: FormData) => data.orgName || data.siteName || data.siteUrl || 'Unnamed organisation';

/** Everything that moves whole sets of answers in and out of the form. */
export function AnswersMenu({ blank, earlier, onSave, onOpen, onImport, onRestore, onClear }: {
  blank: boolean;
  earlier: Earlier[];
  onSave: () => void;
  onOpen: (file: File) => void;
  onImport: () => void;
  onRestore: (earlier: Earlier) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (action: () => void) => () => {
    setOpen(false);
    button.current?.focus();
    action();
  };

  return (
    <div
      className="menu"
      ref={menu}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    >
      <button ref={button} type="button" className="quiet" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        Your answers <Chevron />
      </button>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so that choosing the same file again still counts as a change.
          e.target.value = '';
          if (file) onOpen(file);
        }}
      />
      {open && (
        <div className="menu-list" id={id}>
          <p className="hint">Kept in this browser as you type. Save a file to move or share them.</p>
          <button type="button" disabled={blank} onClick={choose(onSave)}>Save answers to a file</button>
          <button type="button" onClick={choose(() => picker.current?.click())}>Open answers from a file</button>
          <button type="button" onClick={choose(onImport)}>Import existing schema</button>
          {earlier.length > 0 && (
            <div role="group" aria-labelledby={`${id}-earlier`}>
              <p className="menu-title" id={`${id}-earlier`}>Bring back earlier answers</p>
              {earlier.map((e) => (
                <button type="button" key={e.replacedAt} onClick={choose(() => onRestore(e))}>
                  <span className="name">{nameOf(e.data)}</span>{' '}
                  <span className="when">{when.format(e.replacedAt)}</span>
                </button>
              ))}
            </div>
          )}
          <button type="button" className="last" disabled={blank} onClick={choose(onClear)}>Start over</button>
        </div>
      )}
    </div>
  );
}
