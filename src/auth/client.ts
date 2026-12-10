// Better Auth in the browser: verifying a sign-in code and signing out. Asking for the email is a server function
// (online/api.ts requestSignIn), so the link and the code arrive in one email.
import { createAuthClient } from 'better-auth/react';
import { emailOTPClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
