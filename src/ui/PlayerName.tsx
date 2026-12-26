// A name on a board. Tapped (`report`, on the screens; not during a game), it can be reported (online/reports.ts):
// in its own row, since a toast can be under the consent question. The name is then hidden on this device at once,
// whatever is decided about it.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { toast as show } from 'sonner';
import { store } from '../core/storage';
import { reportName } from '../online/reports';
import { PendingButton } from './Pending';
import { toast } from './Toast';

const KEY = 'hiddenNames';
let hidden: Set<string> | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
function read(): Set<string> {
  if (hidden) return hidden;
  try {
    hidden = new Set(JSON.parse(store.getItem(KEY) ?? '[]') as string[]);
  } catch {
    hidden = new Set();
  }
  return hidden;
}
function hide(id: string): void {
  store.setItem(KEY, JSON.stringify([...read(), id].slice(-200)));
  hidden = null;
  listeners.forEach((fn) => fn());
}

async function report(id: string): Promise<void> {
  try {
    await reportName({ data: { id } });
  } catch {
    show.error('Couldn’t send the report. Try again when you are online.');
    return;
  }
  hide(id);
  toast('Reported. We’ll look at it.');
}

/** How long "Report name" stays beside a tapped name. */
const OPEN_MS = 6000;

export function PlayerName({ id, name, me, report: may }: { id: string; name: string; me: boolean; report?: boolean }) {
  const gone = useSyncExternalStore(subscribe, () => read().has(id), () => false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(false), OPEN_MS);
    return () => clearTimeout(t);
  }, [open]);
  if (gone && !me) return <span className="n off">Hidden name</span>;
  if (me || !may) return <span className="n">{name}</span>;
  return (
    <>
      <button type="button" className="n" title={name} aria-expanded={open} onClick={() => setOpen(!open)}>
        {name}
      </button>
      {open && (
        <PendingButton className="report" busyLabel="Sending" onClick={() => report(id)}>
          Report name
        </PendingButton>
      )}
    </>
  );
}
