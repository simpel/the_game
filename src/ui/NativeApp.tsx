// The apps only: wires the phone to the game (back, background, links, the screen kept on) and the touches each
// platform expects (ui/touch.ts). Draws nothing.
import { useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { bridge } from '../app/bridge';
import { S } from '../core/state';
import { viewed } from '../online/analytics';
import { startPush } from '../online/push';
import { device } from '../platform/device';
import { allClosed, goBack, walked } from './back';
import { useGameTick } from './hooks';
import { bindTouch } from './touch';
import { useUpdate } from './useUpdate';

const IDLE_MS = 3000;

let bound = false;

export function NativeApp({ path }: { path: string }) {
  const navigate = useNavigate();
  useGameTick();
  useEffect(() => {
    if (bound || !device.app) return;
    bound = true; // once: the phone's listeners live as long as the app
    const go = (to: string): void => void navigate({ to, replace: true });
    const back = (): void => goBack(go);
    device.app.onBack(back);
    device.app.onActive((active) => (active ? device.updates?.check() : bridge.pause?.()));
    device.app.onLink((to) => void navigate({ to }));
    device.app.push?.onOpen((to) => void navigate({ to }));
    startPush();
    bindTouch(back);
    const at = device.updates?.openAt();
    if (at && at !== '/') void navigate({ to: at });
    device.updates?.check();
  }, [navigate]);
  useEffect(() => {
    walked(path);
    viewed(path);
  }, [path]);
  // an update takes over on the menu, once nobody has touched it for a moment
  const update = useUpdate();
  const waiting = path === '/' && update?.state === 'ready';
  useEffect(() => {
    if (!waiting) return;
    let timer = 0;
    const wait = (): void => {
      clearTimeout(timer);
      timer = window.setTimeout(() => (allClosed() && !document.hidden ? device.updates?.apply('/') : wait()), IDLE_MS);
    };
    wait();
    addEventListener('pointerdown', wait, true);
    return () => {
      clearTimeout(timer);
      removeEventListener('pointerdown', wait, true);
    };
  }, [waiting]);
  const playing = path === '/play' && S?.phase === 'play' && !S.paused;
  useEffect(() => {
    if (!playing) return;
    device.app?.keepAwake(true);
    return () => device.app?.keepAwake(false);
  }, [playing]);
  return null;
}
