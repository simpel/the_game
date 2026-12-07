// The cog button: settings that aren't the game itself (sound, fitting the map) live behind it.
import { isMuted, setMuted } from '../audio';
import { overview } from '../input/modes';
import { $ } from './dom';
import { bindDropMenu, closeMenu, isMenuOpen } from './dropMenu';
import { COG_ICON, FIT_ICON, SOUND_OFF_ICON, SOUND_ON_ICON } from './icons';

export function toggleMute(): void {
  setMuted(!isMuted());
  renderSettings();
}

function renderSettings(): void {
  if (!isMenuOpen('cogMenu')) return;
  const sound = $('cogMenu').querySelector('[data-s=sound]');
  sound.innerHTML = (isMuted() ? SOUND_OFF_ICON : SOUND_ON_ICON) + `<span class="tag">${isMuted() ? 'Sound off' : 'Sound on'}</span>`;
  sound.setAttribute('aria-label', isMuted() ? 'Sound off (tap to turn on)' : 'Sound on (tap to mute)');
  sound.classList.toggle('on', isMuted());
  const fit = $('cogMenu').querySelector('[data-s=fit]');
  fit.innerHTML = FIT_ICON + '<span class="tag">Fit map</span>';
  fit.setAttribute('aria-label', 'Fit map');
}

export function bindSettingsMenu(): void {
  $('cogBtn').innerHTML = COG_ICON;
  bindDropMenu('cogBtn', 'cogMenu', renderSettings);
  $('cogMenu').querySelector('[data-s=sound]').onclick = toggleMute; // stays open: you see it flip
  $('cogMenu').querySelector('[data-s=fit]').onclick = () => {
    overview();
    closeMenu('cogMenu');
  };
}
