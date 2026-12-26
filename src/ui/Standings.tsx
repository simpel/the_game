// A challenge's board: places, names, roads, and who is on the road right now.
import type { Standing } from '../online/challenge';
import { PlayerName } from './PlayerName';

/** `max` rows: the top, and always the player's own (with the one just ahead of them) if they are further down. */
export function StandingsList({ rows, me, max = 20, report }: { rows: Standing[]; me?: string; max?: number; report?: boolean }) {
  const ranked = rows.map((r) => ({ ...r, rank: rows.findIndex((o) => o.road === r.road) + 1 })); // the same road shares a place
  const at = ranked.findIndex((r) => r.id === me);
  const shown = at < max ? ranked.slice(0, max) : [...ranked.slice(0, max - 2), ...ranked.slice(at - 1, at + 1)];
  return (
    <ol className="lb live">
      {shown.map((r, i) => (
        <li key={r.id} className={(r.id === me ? 'me' : '') + (at >= max && i === max - 2 ? ' gap' : '')}>
          <span className="r">{r.rank}</span>
          <PlayerName id={r.id} name={r.name} me={r.id === me} report={report} />
          {r.playing && <span className="now">{`wave ${r.wave}`}</span>}
          <span className="v">{r.road}</span>
        </li>
      ))}
    </ol>
  );
}
