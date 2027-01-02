import { Link, createFileRoute } from '@tanstack/react-router';
import { page } from '../../app/seo';
import { fetchTotals } from '../../online/totals';
import { Count } from '../../ui/Count';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/about')({
  head: () => page('/about', 'About · Road', 'Road is a free, minimal tower defense game by Joel Sandén, made in Falkenberg, Sweden. How much road every player has built together, and how many games, waves and towers.'),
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
      <h1 id="aboutName">Road</h1>
      <p className="msg">Made with ❤️ by Joel Sandén in Falkenberg, Sweden.</p>
      {t && t.games > 0 && (
        <ol id="aboutTotals">
          {rows.map(([value, label], i) => (
            <li key={label} className={i ? 'tile' : undefined}>
              <Count value={value} from={0} delay={250 + i * 140} />
              <span className="lbl">{label}</span>
            </li>
          ))}
        </ol>
      )}
      <nav id="aboutLinks">
        <a className="pill sec" id="tuneLink" href="/engine">
          How the game tunes itself
        </a>
        <Link className="pill ghost" to="/privacy">
          Privacy
        </Link>
      </nav>
    </Screen>
  );
}
