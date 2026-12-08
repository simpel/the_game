// Keyboard: P / Esc pause, F fast forward, M mute, D dev menu (where allowed), N sends the next wave, Space / Enter plays from the start scene and restarts after game over.
import { S } from '../core/state';
import { Overlay } from '../ui/overlay';
import { nextWave } from '../sim/log';
import { toggleDev } from '../ui/devMenu';
import { toggleMute } from '../ui/settingsMenu';
import { toggleFast, togglePause } from '../ui/timeMenu';

export function bindKeyboard(newGame: () => void): void {
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'p' || e.key === 'Escape') return togglePause();
    if (e.key === 'm') return toggleMute();
    if (e.key === 'd') return toggleDev();
    if (e.key === 'f') return toggleFast();
    if (e.key === 'n') return void nextWave();
    if ((e.key === ' ' || e.key === 'Enter') && Overlay.isOpen('start') && !Overlay.isOpen('acct') && !Overlay.isOpen('stats')) return Overlay.close('start');
    if ((e.key === ' ' || e.key === 'Enter') && S.phase === 'over') newGame();
  });
}
