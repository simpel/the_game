// A friend's map (/c/<id>): their finished run, to beat on the same map. The link's preview shows the map they left.
import { createFileRoute, notFound } from '@tanstack/react-router';
import { SITE } from '../../app/site';
import { fetchChallenge, type Challenge } from '../../online/challenge';
import { ChallengeScreen } from '../../ui/ChallengeScreen';

const headline = (c: Challenge): string => (c.score ? `Beat ${c.by ?? 'my'}${c.by ? '’s' : ''} road of ${c.score.road}` : 'Beat my map');
const DARE = 'The same map, the same waves. Can you keep a longer road? Free, right in your browser.';

export const Route = createFileRoute('/_game/c/$id')({
  loader: async ({ params }) => {
    const c = await fetchChallenge({ data: { id: params.id } });
    if (!c) throw notFound();
    return c;
  },
  head: ({ loaderData: c }) => {
    if (!c) return {};
    const title = headline(c);
    const image = c.picture && `${SITE}/api/share/${c.picture}.png`;
    return {
      meta: [
        { title: `${title} · Road` },
        { name: 'description', content: DARE },
        { name: 'robots', content: 'noindex' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: DARE },
        { property: 'og:url', content: `${SITE}/c/${c.id}` },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: DARE },
        ...(image
          ? [
              { property: 'og:image', content: image },
              { property: 'og:image:alt', content: `The map to beat, a road of ${c.score?.road ?? ''}` },
              { name: 'twitter:image', content: image },
            ]
          : []),
      ],
    };
  },
  component: Duel,
});

function Duel() {
  const c = Route.useLoaderData();
  return <ChallengeScreen key={c.id} c={c} />;
}
