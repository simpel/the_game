// The cog button's settings that aren't the game itself (sound, fitting the map); the menu is React (game/Hud.tsx).
import { emit } from '../core/events';
import { isMuted, setMuted } from '../audio';

export function toggleMute(): void {
  setMuted(!isMuted());
  emit('changed');
}
