// The weekly challenge: a week, Monday to Monday (UTC), with one map, the same for everyone. Its board is the week's
// leaderboard. Players only ever read "weekly challenge"; in the code and the database it is a season.
import { createFileRoute } from '@tanstack/react-router';
import { fetchSeason } from '../../online/challenge';
import { ChallengeScreen } from '../../ui/ChallengeScreen';
import { Screen } from '../../ui/Screen';

const TITLE = 'Weekly challenge · Road';
const ABOUT = 'A new map every Monday, the same for everyone. Hold the longest road before the week is over.';

export const Route = createFileRoute('/_game/weekly')({
  head: () => ({
    meta: [{ title: TITLE }, { name: 'description', content: ABOUT }, { property: 'og:title', content: TITLE }, { property: 'og:description', content: ABOUT }],
  }),
  loader: () => fetchSeason(),
  component: Weekly,
});

function Weekly() {
  const c = Route.useLoaderData();
  if (c) return <ChallengeScreen key={c.id} c={c} />;
  return (
    <Screen id="challenge" back>
      <span className="lbl">Weekly challenge</span>
      <p className="msg">The weekly challenge can’t be reached just now. Try again in a minute.</p>
    </Screen>
  );
}
