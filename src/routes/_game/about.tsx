import { Link, createFileRoute } from '@tanstack/react-router';
import { fetchTotals } from '../../online/totals';
import { Count } from '../../ui/Count';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/about')({
  head: () => ({ meta: [{ title: 'About · Road' }] }),
  loader: () => fetchTotals(),
  staleTime: 60_000,
  component: About,
});

function About() {
  const t = Route.useLoaderData();
  const rows: [number, string][] = t
    ? [
        [t.road, 'road built, all players together'],
        [t.games, 'games played'],
        [t.players, 'players'],
        [t.waves, 'waves survived'],
        [t.kills, 'enemies defeated'],
        [t.towers, 'towers built'],
        [t.hours, 'hours played'],
      ]
    : [];
  return (
    <Screen id="about" back>
      <span className="lbl">About</span>
      <div id="aboutName">Road</div>
      <p className="msg">Made with ❤️ by Joel Sandén in Falkenberg, Sweden.</p>
      {t && t.games > 0 && (
        <ol id="aboutTotals">
          {rows.map(([value, label], i) => (
            <li key={label}>
              <Count value={value} from={0} delay={250 + i * 140} />
              <span className="lbl">{label}</span>
            </li>
          ))}
        </ol>
      )}
      <a className="pill ghost" id="tuneLink" href="/engine">
        How the game tunes itself
      </a>
      <Link className="pill ghost" to="/privacy">
        Privacy
      </Link>
    </Screen>
  );
}
