// A full-screen overlay (the menu, the leaderboard, a sheet…): centred body that scrolls when tall, an optional
// Menu button top left (it slides in from the side, style.css). Opened in the browser, its content drops in; the
// screen a page loads on is simply there (the server rendered it). Screens leave at once, with no exit animation:
// going from one screen to the next is a plain page change, and only the new screen's backdrop fades in when
// it opens over the game itself.
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { bridge } from '../app/bridge';
import { S } from '../core/state';
import { device } from '../platform/device';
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
  /** A question over the game: in the apps a sheet (iOS) or a dialog (Android), closed by back or a tap beside it. */
  sheet?: boolean;
}

/** When a screen last left: a screen opening right behind it replaces it, and keeps the backdrop solid. */
let lastExit = -Infinity;

export function Screen({ id, children, back, modal, sheet }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (hydrated) motion.overlayIn(ref.current!, performance.now() - lastExit < 100);
    return () => void (lastExit = performance.now());
  }, []);
  return (
    <div id={id} className="ov" data-modal={modal ? '' : undefined} data-sheet={sheet && device.app ? '' : undefined} ref={ref}>
      <div className="ov-body">{children}</div>
      {back && <BackButton />}
    </div>
  );
}

/** Top left on every screen: back to the menu, a fresh map waiting behind it if the run was over. */
function BackButton() {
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
