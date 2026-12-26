// The daily map became the season's (/season): links sent before still work.
import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_game/daily')({
  beforeLoad: () => {
    throw redirect({ to: '/season' });
  },
});
