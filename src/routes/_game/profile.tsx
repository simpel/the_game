import { createFileRoute } from '@tanstack/react-router';
import { PRIVATE } from '../../app/seo';
import { AccountScreen } from '../../online/Account';

export const Route = createFileRoute('/_game/profile')({
  head: () => PRIVATE('Profile · Road'),
  component: () => <AccountScreen want="profile" />,
});
