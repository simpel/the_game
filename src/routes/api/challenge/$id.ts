// A challenge's live board as server-sent events: /api/challenge/<id>. One `data:` message per change, the whole
// board each time; the browser's EventSource reconnects by itself.
import { createFileRoute } from '@tanstack/react-router';
import { prisma } from '../../../db/prisma.server';
import { watch } from '../../../online/hub.server';

/** A comment this often keeps proxies from closing a quiet stream. */
const BEAT_MS = 25_000;

export const Route = createFileRoute('/api/challenge/$id')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const found = await prisma.challenge.findUnique({ where: { id: params.id }, select: { id: true } });
        if (!found) return new Response('Not found\n', { status: 404 });
        const text = new TextEncoder();
        let stop = (): void => {};
        const body = new ReadableStream<Uint8Array>({
          start(out) {
            const send = (s: string): void => {
              try {
                out.enqueue(text.encode(s));
              } catch {
                stop(); // the browser is gone
              }
            };
            const beat = setInterval(() => send(': still here\n\n'), BEAT_MS);
            const unwatch = watch(params.id, (s) => send(`data: ${JSON.stringify(s)}\n\n`));
            stop = () => {
              clearInterval(beat);
              unwatch?.();
              stop = () => {};
              try {
                out.close();
              } catch {} // closed already
            };
            if (!unwatch) return stop();
            request.signal.addEventListener('abort', () => stop());
            send('retry: 3000\n\n');
          },
          cancel: () => stop(),
        });
        return new Response(body, {
          headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' },
        });
      },
    },
  },
});
