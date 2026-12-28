// The leaderboard: fetched on the server, so it arrives filled in. This week by default (its map's board), all time with ?all=true.
import { Link, createFileRoute } from '@tanstack/react-router';
import { page } from '../../app/seo';
import { Swords, Trophy as TrophyIcon } from 'lucide-react';
import { fetchBoard } from '../../online/board';
import { useOnline } from '../../ui/hooks';
import { GamesButton } from '../../ui/GamesButton';
import { PlayerName } from '../../ui/PlayerName';
import { Reports } from '../../ui/Reports';
import { Screen } from '../../ui/Screen';

const TROPHY = ['#d9a531', '#a9b1ba', '#b87333']; // gold, silver, bronze

const Trophy = ({ color }: { color: string }) => <TrophyIcon color={color} fill={color} fillOpacity={0.25} />;

// fixed locale and zone: the server and the browser must print the same date
const day = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const Route = createFileRoute('/_game/leaderboard')({
  head: () => page('/leaderboard', 'Leaderboard · Road', 'The longest roads in Road, the free tower defense game: this week’s challenge and all time. Only runs the server has replayed and verified count.'),
  validateSearch: (s: Record<string, unknown>): { all?: true } => (s.all === true || s.all === 'true' ? { all: true } : {}),
  loaderDeps: ({ search }) => ({ all: !!search.all }),
  loader: ({ deps }) => fetchBoard({ data: { all: deps.all } }),
  staleTime: 10_000,
  component: Board,
});

function Board() {
  const board = Route.useLoaderData();
  const { all } = Route.useSearch();
  const me = useOnline().user?.id;
  const rows = board?.rows;
  return (
    <Screen id="board" back>
      <span className="lbl">Leaderboard</span>
      <div id="lbTabs" role="tablist">
        <Link to="/leaderboard" search={{}} className={all ? '' : 'on'} role="tab" aria-selected={!all}>
          This week
        </Link>
        <Link to="/leaderboard" search={{ all: true }} className={all ? 'on' : ''} role="tab" aria-selected={!!all}>
          All time
        </Link>
      </div>
      {!all && board?.season && <p className="msg" id="lbNote">{`Best roads in the weekly challenge. A new one starts ${day(board.season.ends)}.`}</p>}
      {all && <GamesButton view="board" />}
      <ol className="lb">
        {rows?.map((r) => (
          <li key={r.id} className={r.id === me ? 'me' : ''}>
            <span className="r">{r.rank <= 3 ? <Trophy color={TROPHY[r.rank - 1]} /> : r.rank}</span>
            <PlayerName id={r.id} name={r.display_name} me={r.id === me} report />
            <span className="v">{r.best_road}</span>
          </li>
        ))}
      </ol>
      {rows && !rows.length && <p className="msg">{all ? 'No verified runs yet.' : 'No verified runs this week yet. Be the first.'}</p>}
      {!all && board?.season && (
        <Link className="pill" to="/weekly">
          <Swords />
          Play the weekly challenge
        </Link>
      )}
      {!board && <p className="msg">The leaderboard can't be reached just now.</p>}
      <Reports />
    </Screen>
  );
}
