// The leaderboard: fetched on the server, so it arrives filled in.
import { createFileRoute } from '@tanstack/react-router';
import { fetchBoard } from '../../online/board';
import { useOnline } from '../../ui/hooks';
import { Screen } from '../../ui/Screen';

const TROPHY = ['#d9a531', '#a9b1ba', '#b87333']; // gold, silver, bronze

const Trophy = ({ color }: { color: string }) => (
  <svg viewBox="0 0 24 24" fill={color} fillOpacity=".25" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </svg>
);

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
