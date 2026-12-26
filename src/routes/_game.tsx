// Everything but /engine: the map (a canvas the game draws on once it has loaded in the browser), the user menu,
// and the screen for the URL over it. The server renders the screen; the game comes up behind it.
import {
  ClientOnly,
  Outlet,
  createFileRoute,
  useLocation,
} from "@tanstack/react-router";
import { lazy, Suspense, useLayoutEffect } from "react";
import css from "../style.css?url";
import { bridge, ui } from "../app/bridge";
import { S } from "../core/state";
import { isApp } from "../platform/env";
import { Consent } from "../ui/Consent";
import { NativeApp } from "../ui/NativeApp";
import { Toaster } from "../ui/Toast";
import { UserMenu } from "../ui/UserMenu";

// the game: canvas, HUD, tray, menus (browser only, in its own chunk)
const Stage = lazy(() => import("../game/Stage"));

export const Route = createFileRoute("/_game")({
  head: () => ({ links: [{ rel: "stylesheet", href: css }] }),
  component: GameLayout,
});

function GameLayout() {
  const path = useLocation({ select: (l) => l.pathname });
  useLayoutEffect(() => {
    ui.path = path;
    // leaving a finished run (back, or the browser's back button): a fresh map waits behind the menu
    if (path !== "/play" && S?.phase === "over") bridge.newGame?.();
  }, [path]);
  return (
    <>
      <noscript>
        <main
          style={{
            position: "fixed",
            inset: 0,
            display: "grid",
            placeContent: "center",
            textAlign: "center",
            padding: 24,
            fontFamily: "system-ui,sans-serif",
          }}
        >
          <h1>Road</h1>
          <p>
            A minimal tower defense game. Drag towers onto the map and hold the
            road against every wave. Your score is the length of your road.
          </p>
          <p>Road needs JavaScript to run. Please enable it and reload.</p>
        </main>
      </noscript>
      <canvas id="c" role="img" aria-label="Road game board" />
      <canvas id="s" aria-hidden="true" />
      <ClientOnly>
        <Suspense fallback={null}>
          <Stage />
        </Suspense>
      </ClientOnly>
      <UserMenu />
      <Outlet />
      <Toaster />
      <Consent path={path} />
      {isApp && <NativeApp path={path} />}
    </>
  );
}
