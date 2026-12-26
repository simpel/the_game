// Better Auth in the browser: the silent guest account, verifying a sign-in code and signing out. Asking for the email is a server function
// (online/api.ts requestSignIn), so the link and the code arrive in one email.
import { createAuthClient } from 'better-auth/react';
import { apiUrl, isApp } from '../platform/env';
import { token } from '../platform/token';
import { anonymousClient, emailOTPClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  plugins: [emailOTPClient(), anonymousClient()],
  // the apps: the server is elsewhere, and the session a token instead of a cookie (platform/token.ts)
  ...(isApp
    ? {
        baseURL: apiUrl(''),
        fetchOptions: {
          credentials: 'omit' as const,
          auth: { type: 'Bearer' as const, token: () => token.get() },
          onSuccess: ({ response }: { response: Response }) => {
            const t = response.headers.get('set-auth-token');
            if (t) token.set(t);
          },
        },
      }
    : {}),
});
