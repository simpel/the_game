import { createFileRoute } from '@tanstack/react-router';
import { AccountScreen } from '../../online/Account';

export const Route = createFileRoute('/_game/sign-in')({
  head: () => ({ meta: [{ title: 'Sign in · Road' }] }),
  component: () => <AccountScreen want="sign-in" />,
});
