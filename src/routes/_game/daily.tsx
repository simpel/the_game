// The daily map became the weekly challenge (/weekly): links sent before still work.
import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_game/daily')({
  beforeLoad: () => {
    throw redirect({ to: '/weekly' });
  },
});
