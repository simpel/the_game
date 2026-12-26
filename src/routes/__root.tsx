// The document shell for every page: head tags, and who is playing (verified on the server from the session
// cookie, so the first paint already shows the right name and best road).
import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router';
import { SITE } from '../app/site';
import css from '../style.css?url';
import { useEffect, useState, type ReactNode } from 'react';
import { TRACKER } from '../online/analytics';
import { initOnline, seedSession } from '../online/client';
import { fetchSession, NOBODY } from '../online/session';
import { isApp } from '../platform/env';
import { SessionContext } from '../ui/hooks';
import { markHydrated } from '../ui/Screen';

const DESC = 'A minimal tower defense for your browser. Drag towers onto the map, hold the road against every wave, and see how long a road you can keep. Free, no install, built for mobile.';
const TITLE = 'Road: a minimal tower defense game';

const LD = {
  '@context': 'https://schema.org', '@type': 'VideoGame', name: 'Road', url: `${SITE}/`, description: DESC, image: `${SITE}/og.png`,
  genre: ['Tower defense', 'Strategy'], applicationCategory: 'Game', operatingSystem: 'Any (web browser)', playMode: 'SinglePlayer', inLanguage: 'en',
  isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, author: { '@type': 'Person', name: 'Joel Sandén' },
};

export const Route = createRootRoute({
  // the session is per user: never cached by a shared cache
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  // the apps' one page is made at build time, for nobody: they ask as they start (online/client.ts initOnline)
  loader: () => (isApp ? NOBODY : fetchSession()),
  // fetched with the first page only; the browser's Supabase client keeps it current after that
  staleTime: Infinity,
  shouldReload: false,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover' },
      { name: 'theme-color', content: '#efe9df' },
      { name: 'color-scheme', content: 'light' },
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-title', content: 'Road' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      { name: 'format-detection', content: 'telephone=no' },
      { title: TITLE },
      { name: 'description', content: DESC },
      { name: 'author', content: 'Joel Sandén' },
      { name: 'robots', content: 'index,follow,max-image-preview:large' },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'Road' },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESC },
      { property: 'og:url', content: `${SITE}/` },
      { property: 'og:locale', content: 'en_US' },
      { property: 'og:image', content: `${SITE}/og.png` },
      { property: 'og:image:type', content: 'image/png' },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'Road: a winding white road on a warm beige map' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: TITLE },
      { name: 'twitter:description', content: DESC },
      { name: 'twitter:image', content: `${SITE}/og.png` },
      { name: 'twitter:image:alt', content: 'Road: a winding white road on a warm beige map' },
    ],
    links: [
      { rel: 'canonical', href: `${SITE}/` },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'icon', href: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
    scripts: [{ type: 'application/ld+json', children: JSON.stringify(LD) }, ...TRACKER],
  }),
  component: Root,
  notFoundComponent: NotFound,
});

/** Any path that isn't a screen: the game's look, a way back to the menu. */
function NotFound() {
  return (
    <>
      {/* the game's styles (the game layout links them; a missing page never reaches it) */}
      <link rel="stylesheet" href={css} precedence="default" />
      <div className="ov" style={{ background: 'var(--bg)' }}>
        <div className="ov-body">
          <span className="lbl">404</span>
          <div id="aboutName">Dead end</div>
          <p className="msg">This road doesn’t go anywhere.</p>
          <Link className="pill" to="/">
            Back to the menu
          </Link>
        </div>
      </div>
    </>
  );
}

function Root() {
  const session = Route.useLoaderData();
  // the browser's account store starts from what the server rendered, before the first render, so the page hydrates
  // exactly as it was served (the server reads the context instead: its module state is shared by every request)
  useState(() => typeof window !== 'undefined' && seedSession(session));
  useEffect(() => {
    markHydrated();
    initOnline();
  }, []);
  return (
    <SessionContext.Provider value={session}>
      <Document>
        <Outlet />
      </Document>
    </SessionContext.Provider>
  );
}

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
