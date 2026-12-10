// Keyboard: P / Esc pause, F fast forward, M mute, D dev menu (where allowed), N sends the next wave, Space / Enter plays from the menu and restarts after game over.
import { S } from '../core/state';
import { ui } from '../app/bridge';
import { nextWave } from '../sim/log';
import { toggleDev } from '../ui/devMenu';
import { toggleMute } from '../ui/settingsMenu';
import { toggleFast, togglePause } from '../ui/timeMenu';

export function bindKeyboard(go: { newGame: () => void; play: () => void }): void {
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'p' || e.key === 'Escape') return togglePause();
    if (e.key === 'm') return toggleMute();
    if (e.key === 'd') return toggleDev();
    if (e.key === 'f') return toggleFast();
    if (e.key === 'n') return void nextWave();
    // on a button, Space / Enter is that button's
    if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement).closest?.('button, a')) return;
    if ((e.key === ' ' || e.key === 'Enter') && ui.path === '/') return go.play();
    if ((e.key === ' ' || e.key === 'Enter') && ui.path === '/play' && S.phase === 'over') go.newGame();
  });
}
