// A shared run (/r/<id>): what a friend sees after tapping the link, and the tags that put the run's own map and
// score in the link's preview.
import { Link, createFileRoute, notFound } from '@tanstack/react-router';
import { SITE } from '../../app/site';
import { apiUrl } from '../../platform/env';
import { fetchShare, PREVIEW, type SharedRun } from '../../online/share';
import { Screen } from '../../ui/Screen';

const picture = (id: string): string => `/api/share/${id}.png`;
const headline = (r: SharedRun): string => `A road of ${r.road} through ${r.wave} ${r.wave === 1 ? 'wave' : 'waves'}`;
const DARE = 'Can you keep a longer one? Road is a free tower defense game, right in your browser.';

export const Route = createFileRoute('/_game/r/$id')({
  loader: async ({ params }) => {
    const run = await fetchShare({ data: { id: params.id } });
    if (!run) throw notFound();
    return run;
  },
  head: ({ loaderData: r }) => {
    if (!r) return {};
    const title = headline(r);
    const image = SITE + picture(r.id);
    const alt = `The map of this run, a road of ${r.road}`;
    return {
      meta: [
        { title: `${title} · Road` },
        { name: 'description', content: DARE },
        { name: 'robots', content: 'noindex' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: DARE },
        { property: 'og:url', content: `${SITE}/r/${r.id}` },
        { property: 'og:image', content: image },
        { property: 'og:image:alt', content: alt },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: DARE },
        { name: 'twitter:image', content: image },
        { name: 'twitter:image:alt', content: alt },
      ],
    };
  },
  component: Shared,
});

function Shared() {
  const r = Route.useLoaderData();
  return (
    <Screen id="shared" back>
      <img src={apiUrl(picture(r.id))} width={PREVIEW.width} height={PREVIEW.height} alt={`${headline(r)}: the map as it stood`} />
      <h2>Can you keep a longer road?</h2>
      <Link className="pill" to="/play">
        Play
      </Link>
    </Screen>
  );
}
