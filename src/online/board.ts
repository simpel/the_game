import { $, escapeHtml } from '../ui/dom';
import { Overlay } from '../ui/overlay';
import { fetchBoard, online } from './client';

const TROPHY = ['#d9a531', '#a9b1ba', '#b87333']; // gold, silver, bronze
const trophy = (color: string): string =>
  `<svg viewBox="0 0 24 24" fill="${color}" fill-opacity=".25" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`;

/** The highscores sheet, opened from the game-over screen. */
export function openBoard(): void {
  Overlay.open('board');
  showBoard();
}

export async function showBoard(): Promise<void> {
  const list = $('lb');
  const rows = await fetchBoard();
  if (!rows) {
    list.innerHTML = '';
    return;
  }
  const me = online.user?.id;
  list.innerHTML = rows
    .map((r) => `<li class="${r.id === me ? 'me' : ''}"><span class="r">${r.rank <= 3 ? trophy(TROPHY[r.rank - 1]) : r.rank}</span><span class="n">${escapeHtml(r.display_name)}</span><span class="v">${r.best_road}</span></li>`)
    .join('');
}
