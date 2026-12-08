// Sound: plays a synthesized sound for each game event. Sounds follow the simulation,
// so they stop while it is paused or a menu is open.
import { on } from '../core/events';
import { setBackground, unlock } from './engine';
import * as sound from './sounds';

export { isMuted, setMuted } from './engine';

export function bindAudio(): void {
  // the first tap or key turns audio on (browsers block it before that)
  for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, unlock, { capture: true });
  document.addEventListener('visibilitychange', () => setBackground(document.hidden));

  on('fire', (shooter) => sound.fireSounds[shooter]());
  on('impact', sound.impact);
  on('kill', sound.kill);
  // a hit on the base makes no sound of its own: the alarm pulse (from tickAlarm) is the signal
  on('alarm', sound.alarm);
  on('jammed', sound.jammed);
  on('placed', sound.placed);
  on('removed', sound.removed);
  on('upgradeDone', sound.upgradeDone);
  on('goal', sound.goal);
  on('healed', sound.healed);
  on('waveStart', sound.waveStart);
  on('roadGrew', sound.roadGrew);
  on('dug', sound.dug);
  on('tunnelOpen', sound.tunnelOpen);
  on('gateHit', sound.gateHit);
  on('sonic', sound.sonic);
  on('banner', sound.banner);
  on('gameOver', sound.gameOver);
}
