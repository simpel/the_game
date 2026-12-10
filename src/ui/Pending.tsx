// A button with a pending state: disabled, its label swapped for `label` and three animated dots while `work` runs.
import { useState, type ButtonHTMLAttributes } from 'react';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  /** Shown while the work runs ("Sending"). */
  busyLabel: string;
  onClick: () => Promise<unknown>;
}

export function PendingButton({ busyLabel, onClick, children, className = '', ...rest }: Props) {
  const [busy, setBusy] = useState(false);
  const run = async (): Promise<void> => {
    if (busy) return; // a second tap while it runs does nothing
    setBusy(true);
    try {
      await onClick();
    } finally {
      setBusy(false);
    }
  };
  return (
    <button {...rest} className={className + (busy ? ' pending' : '')} disabled={busy || rest.disabled} aria-busy={busy || undefined} onClick={() => void run()}>
      {busy ? (
        <>
          {busyLabel}
          <span className="dots" aria-hidden="true">
            <i>.</i>
            <i>.</i>
            <i>.</i>
          </span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
