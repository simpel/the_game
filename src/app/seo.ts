// The head tags that make a page its own in search results and link previews: title, description, the canonical
// address, and the Open Graph and X card text. The picture and the rest are the root's (routes/__root.tsx).
import { SITE } from './site';

export function page(path: string, title: string, description: string) {
  const url = SITE + path;
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
    ],
    links: [{ rel: 'canonical', href: url }],
  };
}

/** A page for one player (or the game itself): kept out of search results, its links still followed. */
export const PRIVATE = (title: string) => ({ meta: [{ title }, { name: 'robots', content: 'noindex,follow' }] });
