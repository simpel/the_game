import { createFileRoute } from '@tanstack/react-router';
import { AccountScreen } from '../../online/Account';

export const Route = createFileRoute('/_game/profile')({
  head: () => ({ meta: [{ title: 'Profile · Road' }] }),
  component: () => <AccountScreen want="profile" />,
});
