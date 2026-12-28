import { createFileRoute } from '@tanstack/react-router';
import { PRIVATE } from '../../app/seo';
import { AccountScreen } from '../../online/Account';
import { signInWays } from '../../online/api';

export const Route = createFileRoute('/_game/sign-in')({
  // ?by=email: the email form on its own page, so back (browser or swipe) returns to the two buttons. What the
  // auth server adds on its way back (expired, failed, error) passes through.
  validateSearch: (s: Record<string, unknown>): Record<string, unknown> & { by?: 'email' } => ({ ...s, by: s.by === 'email' ? 'email' : undefined }),
  head: () => PRIVATE('Sign in · Road'),
  loader: () => signInWays().catch(() => []), // offline: the email form, which says so when used
  component: SignInScreen,
});

function SignInScreen() {
  return <AccountScreen want="sign-in" ways={Route.useLoaderData()} />;
}
