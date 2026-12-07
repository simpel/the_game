// Keyboard: P / Esc pause, M mute, U opens the shop, 1–3 pick a card, Space / Enter restarts after game over.
import { S } from '../core/state';
import { toggleMute, togglePause } from '../ui/hud';
import { Overlay } from '../ui/overlay';
import { closeShop, openShop, pickCard } from '../ui/shop';

export function bindKeyboard(newGame: () => void): void {
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    const shopOpen = Overlay.isOpen('offer');
    if (e.key === 'Escape' && shopOpen) return closeShop();
    if (e.key === 'p' || e.key === 'Escape') return togglePause();
    if (e.key === 'm') return toggleMute();
    if (e.key === 'u' && !shopOpen) return openShop();
    if ('123'.includes(e.key) && shopOpen) return pickCard(Number(e.key) - 1);
    if ((e.key === ' ' || e.key === 'Enter') && S.phase === 'over') newGame();
  });
}
