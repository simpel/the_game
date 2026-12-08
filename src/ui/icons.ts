import type { Branch } from '../core/types';

/** Upgrade branch icons: [accessible name, svg]. */
export const BRANCH_ICONS: Record<Branch, [string, string]> = {
  reach: ['reach', `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="9" r="7" stroke-dasharray="2.6 2.2"/><circle cx="9" cy="9" r="2" fill="currentColor" stroke="none"/></svg>`],
  power: ['power', `<svg width="18" height="18" viewBox="0 0 18 18"><path d="M10.5 1.5 4 10h4.2L7 16.5 14 7.6H9.6z" fill="currentColor"/></svg>`],
  speed: ['velocity', `<svg width="20" height="14" viewBox="0 0 22 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l5 5-5 5M12 3l5 5-5 5"/></svg>`],
  armor: ['armor', `<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M9 1.5 15.5 4v4.6c0 3.9-2.7 6.7-6.5 7.9-3.8-1.2-6.5-4-6.5-7.9V4z"/></svg>`],
  guns: ['gate guns', `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="11" r="4"/><path d="M9 7V2"/></svg>`],
  walls: ['walls (+4 lives)', `<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M2 7h3V4h2v3h4V4h2v3h3v9H2z"/></svg>`],
  guard: ['guard gun', `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="11" r="4"/><path d="M9 7V2"/></svg>`],
  field: ['slow field', `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="9" r="3"/><circle cx="9" cy="9" r="7" opacity=".5"/></svg>`],
};

export const PLAY_ICON = `<svg width="14" height="14" viewBox="0 0 14 14"><path d="M4 2l8 5-8 5z" fill="currentColor"/></svg>`;
export const PAUSE_ICON = `<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><rect x="3" y="2" width="3" height="10" rx="1"/><rect x="8" y="2" width="3" height="10" rx="1"/></svg>`;

export const FAST_ICON = `<svg width="16" height="14" viewBox="0 0 16 14" fill="currentColor"><path d="M1.5 2l6.5 5-6.5 5zM8 2l6.5 5L8 12z"/></svg>`;
/** Send the next wave: play into a bar. */
export const NEXT_ICON = `<svg width="16" height="14" viewBox="0 0 16 14" fill="currentColor"><path d="M2 2l8 5-8 5z"/><rect x="11" y="2" width="2.6" height="10" rx="1"/></svg>`;

export const COG_ICON = `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M7.6 1.8h2.8l.4 2 1.4.8 1.9-.7 1.4 2.4-1.5 1.3v1.6l1.5 1.3-1.4 2.4-1.9-.7-1.4.8-.4 2H7.6l-.4-2-1.4-.8-1.9.7-1.4-2.4 1.5-1.3V8.2L2.5 6.9l1.4-2.4 1.9.7 1.4-.8z"/><circle cx="9" cy="9" r="2.3"/></svg>`;
export const FIT_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"/></svg>`;

/** Tower swatch as used in the tray and cards (shapes come from style.css .sh.*). */
export const towerSwatch = (shape: string, color: string): string => `<i class="sh ${shape}" style="background:${color}"></i>`;
export const SOUND_ON_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z" fill="currentColor"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9"/></svg>`;
export const SOUND_OFF_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z" fill="currentColor"/><path d="M11 6l4 4M15 6l-4 4"/></svg>`;
