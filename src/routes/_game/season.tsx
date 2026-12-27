// The weekly challenge's old address (/weekly): links sent before still work.
import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_game/season')({
  beforeLoad: () => {
    throw redirect({ to: '/weekly' });
  },
});
