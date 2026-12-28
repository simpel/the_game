// The image studio (/studio), for devs: put a scene together from the game's own pieces, look at it from any side and
// save the App Store's pictures and the icon. A page of its own: it has the map's canvases to itself.
import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { PRIVATE } from '../app/seo';
import { isApp } from '../platform/env';
import css from '../studio/studio.css?url';
import { useOnline } from '../ui/hooks';

declare const __APP__: boolean; // asked here, not through isApp, so the apps' bundle leaves the studio out
const Studio = typeof __APP__ !== 'undefined' && __APP__ ? () => null : lazy(() => import('../studio/Studio'));

export const Route = createFileRoute('/studio')({
  head: () => {
    const own = PRIVATE('Image studio · Road');
    return { meta: own.meta, links: [{ rel: 'stylesheet', href: css }] };
  },
  component: Page,
});

function Page() {
  const dev = useOnline().profile?.role === 'dev';
  const may = !isApp && (import.meta.env.DEV || dev);
  if (!may)
    return (
      <main id="closed">
        <p>The image studio is for Road’s developers.</p>
        <a href="/sign-in">Sign in</a>
      </main>
    );
  return (
    <ClientOnly>
      <Suspense fallback={null}>
        <Studio />
      </Suspense>
    </ClientOnly>
  );
}
