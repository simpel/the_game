import { $, escapeHtml } from '../ui/dom';
import { fetchBoard, online } from './client';

/** The leaderboard on the game-over screen. */
export async function showBoard(): Promise<void> {
  const list = $('lb');
  $('postBtn').hidden = !online.sb || !!online.user;
  const rows = await fetchBoard();
  if (!rows) {
    list.hidden = true;
    $('lbHead').hidden = true;
    return;
  }
  const me = online.user?.id;
  list.innerHTML = rows
    .map((r) => `<li class="${r.id === me ? 'me' : ''}"><span class="r">${r.rank}</span><span class="n">${escapeHtml(r.display_name)}</span><span class="v">${r.best_road}</span></li>`)
    .join('');
  list.hidden = $('lbHead').hidden = !rows.length;
}
