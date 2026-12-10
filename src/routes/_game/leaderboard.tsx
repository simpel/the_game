// The leaderboard: fetched on the server, so it arrives filled in.
import { createFileRoute } from '@tanstack/react-router';
import { Trophy as TrophyIcon } from 'lucide-react';
import { fetchBoard } from '../../online/board';
import { useOnline } from '../../ui/hooks';
import { Screen } from '../../ui/Screen';

const TROPHY = ['#d9a531', '#a9b1ba', '#b87333']; // gold, silver, bronze

const Trophy = ({ color }: { color: string }) => <TrophyIcon color={color} fill={color} fillOpacity={0.25} />;

export const Route = createFileRoute('/_game/leaderboard')({
  head: () => ({ meta: [{ title: 'Leaderboard · Road' }] }),
  loader: () => fetchBoard(),
  staleTime: 10_000,
  component: Board,
});

function Board() {
  const rows = Route.useLoaderData();
  const me = useOnline().user?.id;
  return (
    <Screen id="board" back>
      <span className="lbl">Leaderboard</span>
      <ol id="lb">
        {rows?.map((r) => (
          <li key={r.id} className={r.id === me ? 'me' : ''}>
            <span className="r">{r.rank <= 3 ? <Trophy color={TROPHY[r.rank - 1]} /> : r.rank}</span>
            <span className="n">{r.display_name}</span>
            <span className="v">{r.best_road}</span>
          </li>
        ))}
      </ol>
      {!rows && <p className="msg">The leaderboard can't be reached just now.</p>}
    </Screen>
  );
}
