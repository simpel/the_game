import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';
import { Unreachable } from './ui/Unreachable';

export function getRouter() {
  return createRouter({
    routeTree,
    // screens are fixed overlays over the canvas: nothing to scroll back to
    scrollRestoration: false,
    defaultPreload: 'intent',
    defaultErrorComponent: Unreachable,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
