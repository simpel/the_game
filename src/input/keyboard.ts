// Keyboard: P / Esc pause, M mute, N starts the next wave, Space / Enter restarts after game over.
import { S } from '../core/state';
import { startWave } from '../sim/waves';
import { toggleMute, togglePause } from '../ui/hud';

export function bindKeyboard(newGame: () => void): void {
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'p' || e.key === 'Escape') return togglePause();
    if (e.key === 'm') return toggleMute();
    if (e.key === 'n') return startWave();
    if ((e.key === ' ' || e.key === 'Enter') && S.phase === 'over') newGame();
  });
}
