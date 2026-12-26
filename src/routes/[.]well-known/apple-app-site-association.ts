// iOS: which links open the app (platform/links.ts). APPLE_TEAM_ID is set once there is a developer account.
import { createFileRoute } from '@tanstack/react-router';
import { APP_ID, APP_LINKS } from '../../platform/links';

export const Route = createFileRoute('/.well-known/apple-app-site-association')({
  server: {
    handlers: {
      GET: () => {
        const team = process.env.APPLE_TEAM_ID;
        if (!team) return new Response('not set up\n', { status: 404 });
        return Response.json({ applinks: { details: [{ appIDs: [`${team}.${APP_ID}`], components: APP_LINKS.map((p) => ({ '/': p })) }] } });
      },
    },
  },
});
