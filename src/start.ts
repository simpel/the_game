// Every request passes here first. Server functions answer the website itself (same origin) and the iPhone and iPad
// apps, whose pages have an address of their own. The apps get CORS without credentials and prove who they are with a
// token, so no other site can act with a player's cookies.
import { createCsrfMiddleware, createMiddleware, createStart, type CustomFetch } from '@tanstack/react-start';
import { apiUrl, isApp } from './platform/env';
import { APP_ORIGINS } from './platform/origins';
import { token } from './platform/token';

const fromApp = (request: Request): boolean => APP_ORIGINS.includes(request.headers.get('Origin') ?? '');

/** What the app reads besides the body: Better Auth's token, and how Start packed the answer. */
const EXPOSED = 'set-auth-token, x-tss-serialized, x-tss-raw, x-tss-context';

const apps = createMiddleware().server(async ({ request, pathname, next }) => {
  if (!fromApp(request) || !(pathname.startsWith('/_serverFn/') || pathname.startsWith('/api/'))) return next();
  const allow = (h: Headers): void => {
    h.set('Access-Control-Allow-Origin', request.headers.get('Origin')!);
    h.append('Vary', 'Origin');
    h.set('Access-Control-Expose-Headers', EXPOSED);
  };
  if (request.method === 'OPTIONS') {
    const headers = new Headers({
      'Access-Control-Allow-Methods': 'GET, POST',
      'Access-Control-Allow-Headers': request.headers.get('Access-Control-Request-Headers') ?? '',
      'Access-Control-Max-Age': '86400',
    });
    allow(headers);
    return new Response(null, { status: 204, headers });
  }
  // the apps never send cookies: a request with both is something else
  if (request.headers.has('Cookie')) return new Response('Forbidden', { status: 403 });
  const result = await next();
  allow(result.response.headers);
  return result;
});

const csrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' && !fromApp(ctx.request) });

const appFetch: CustomFetch = (url, init) => {
  const headers = new Headers(init?.headers);
  const t = token.get();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  return fetch(apiUrl(String(url)), { ...init, headers, credentials: 'omit' });
};

export const startInstance = createStart(() => ({
  requestMiddleware: [apps, csrf],
  ...(isApp ? { serverFns: { fetch: appFetch } } : {}),
}));
