// The next season's numbers (/numbers), for devs: what towers, enemies and upgrades cost and do from Monday on.
import { createFileRoute } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { PRIVATE } from '../app/seo';
import css from '../balance/numbers.css?url';
import { useOnline } from '../ui/hooks';

declare const __APP__: boolean; // as in studio.tsx: the apps' bundle leaves it out
const Numbers = typeof __APP__ !== 'undefined' && __APP__ ? () => null : lazy(() => import('../balance/Numbers'));

export const Route = createFileRoute('/numbers')({
  head: () => {
    const own = PRIVATE('Numbers · Road');
    return { meta: own.meta, links: [{ rel: 'stylesheet', href: css }] };
  },
  component: Page,
});

function Page() {
  if (useOnline().profile?.role !== 'dev')
    return (
      <main>
        <p>The numbers are for Road’s developers.</p>
        <a href="/sign-in">Sign in</a>
      </main>
    );
  return (
    <Suspense fallback={null}>
      <Numbers />
    </Suspense>
  );
}
