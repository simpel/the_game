// Sound: plays a synthesized sound for each game event. Sounds follow the simulation,
// so they stop while it is paused or a menu is open.
import { on } from '../core/events';
import { setBackground, unlock } from './engine';
import * as sound from './sounds';

export { isMuted, setMuted } from './engine';

export function bindAudio(): void {
  // the first tap or key turns audio on (browsers block it before that). A finger only counts as it lifts: iOS keeps
  // a context silent for good if it is only ever resumed as the finger lands
  addEventListener('pointerdown', (e) => e.pointerType === 'mouse' && unlock(), { capture: true });
  for (const type of ['pointerup', 'touchend', 'click', 'keydown'] as const) addEventListener(type, unlock, { capture: true });
  document.addEventListener('visibilitychange', () => setBackground(document.hidden));

  on('fire', (shooter) => sound.fireSounds[shooter]());
  on('kill', sound.kill);
  // a damaged house makes no sound: its alarm is the red pulse on the ground under it (render/depot.ts)
  on('jammed', sound.jammed);
  on('placed', sound.placed);
  on('removed', sound.removed);
  on('unlocked', sound.unlocked);
  on('upgradeDone', sound.upgradeDone);
  on('goal', sound.goal);
  on('healed', sound.healed);
  on('waveStart', sound.waveStart);
  on('roadGrew', sound.roadGrew);
  on('dug', sound.dug);
  on('tunnelOpen', sound.tunnelOpen);
  on('gateHit', sound.gateHit);
  on('sonic', sound.sonic);
  on('heliUp', sound.heliUp);
  on('boom', sound.boom);
  on('banner', sound.banner);
  on('gameOver', sound.gameOver);
}
