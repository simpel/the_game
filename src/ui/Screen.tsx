// A full-screen overlay (the menu, the leaderboard, a sheet…): centred body that scrolls when tall, an optional
// Menu button top left. It fades in when opened in the browser; the screen a page loads on is simply there (the
// server rendered it). When it goes, a copy of it fades out over whatever came next, so leaving a screen eases
// out just as opening one eases in.
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type NumberFlow from 'number-flow';
import { bridge } from '../app/bridge';
import { S } from '../core/state';
import { ChevronLeft } from 'lucide-react';
import * as motion from './motion';

let hydrated = false;
/** Called once the first page has hydrated: from then on screens animate in. */
export const markHydrated = (): void => void (hydrated = true);

interface Props {
  id: string;
  children: ReactNode;
  /** The Menu button top left (every screen but the menu itself and the pause dialog). */
  back?: boolean;
  modal?: boolean;
}

/** A detached copy of a screen, its rolling numbers swapped for plain text (a copied NumberFlow comes up empty). */
function ghostOf(el: HTMLElement): HTMLElement {
  const ghost = el.cloneNode(true) as HTMLElement;
  const live = el.querySelectorAll<NumberFlow>('number-flow');
  ghost.querySelectorAll('number-flow').forEach((n, i) => n.replaceWith(`${live[i]?.numberPrefix ?? ''}${live[i]?.value ?? ''}`));
  ghost.removeAttribute('id'); // the next screen may use the same id
  ghost.style.pointerEvents = 'none';
  return ghost;
}

export function Screen({ id, children, back, modal }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (hydrated) motion.overlayIn(el);
    const parent = el.parentNode!;
    return () => {
      const ghost = ghostOf(el);
      // React strict mode unmounts and remounts in dev without removing anything: only a real exit leaves a ghost
      queueMicrotask(() => {
        if (el.isConnected) return;
        parent.appendChild(ghost);
        motion.overlayOut(ghost, () => ghost.remove());
      });
    };
  }, []);
  return (
    <div id={id} className="ov" data-modal={modal ? '' : undefined} ref={ref}>
      <div className="ov-body">{children}</div>
      {back && <BackButton />}
    </div>
  );
}

/** Top left on every screen: back to the menu, a fresh map waiting behind it if the run was over. */
export function BackButton() {
  const navigate = useNavigate();
  return (
    <button
      className="back"
      type="button"
      onClick={() => {
        if (S?.phase === 'over') bridge.newGame?.();
        void navigate({ to: '/' });
      }}
    >
      <ChevronLeft />
      Menu
    </button>
  );
}
