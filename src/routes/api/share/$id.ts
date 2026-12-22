// A shared run's preview picture: /api/share/<id>.png (og:image on /r/<id>). Cached for a day: a run the verifier refuses later loses it.
import { createFileRoute } from '@tanstack/react-router';
import { prisma } from '../../../db/prisma.server';

export const Route = createFileRoute('/api/share/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const id = params.id.replace(/\.png$/, '');
        const share = await prisma.share.findUnique({ where: { id }, select: { image: true, run: { select: { verify: true } } } });
        if (!share || share.run.verify === 'mismatch' || share.run.verify === 'invalid') return new Response('Not found\n', { status: 404 });
        return new Response(share.image, {
          headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' },
        });
      },
    },
  },
});
