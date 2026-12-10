// Health check for Docker and the deploy gate.
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/health')({
  server: { handlers: { GET: () => new Response('ok\n', { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } }) } },
});
