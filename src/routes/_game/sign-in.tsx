import { createFileRoute } from '@tanstack/react-router';
import { AccountScreen } from '../../online/Account';
import { signInWays } from '../../online/api';

export const Route = createFileRoute('/_game/sign-in')({
  head: () => ({ meta: [{ title: 'Sign in · Road' }] }),
  loader: () => signInWays().catch(() => []), // offline: the email form, which says so when used
  component: SignInScreen,
});

function SignInScreen() {
  return <AccountScreen want="sign-in" ways={Route.useLoaderData()} />;
}
