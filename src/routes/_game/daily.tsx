// The day's map: the same for everyone until midnight UTC, made by the first visit of the day.
import { createFileRoute } from '@tanstack/react-router';
import { fetchDaily } from '../../online/challenge';
import { ChallengeScreen } from '../../ui/ChallengeScreen';
import { Screen } from '../../ui/Screen';

const TITLE = 'Daily challenge · Road';
const ABOUT = 'One map a day, the same for everyone. Hold the longest road before midnight UTC.';

export const Route = createFileRoute('/_game/daily')({
  head: () => ({
    meta: [{ title: TITLE }, { name: 'description', content: ABOUT }, { property: 'og:title', content: TITLE }, { property: 'og:description', content: ABOUT }],
  }),
  loader: () => fetchDaily(),
  component: Daily,
});

function Daily() {
  const c = Route.useLoaderData();
  if (c) return <ChallengeScreen key={c.id} c={c} />;
  return (
    <Screen id="challenge" back>
      <span className="lbl">Daily challenge</span>
      <p className="msg">Today's challenge can't be reached just now.</p>
    </Screen>
  );
}
