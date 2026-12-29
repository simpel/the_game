// The app only: wires the phone to the game (background, links, the screen kept on) and the touches it expects
// (ui/touch.ts). Draws nothing.
import { useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { bridge } from '../app/bridge';
import { S } from '../core/state';
import { viewed } from '../online/analytics';
import { startPush } from '../online/push';
import { fetchTune } from '../online/tune';
import { device } from '../platform/device';
import { goBack, walked } from './back';
import { useGameTick } from './hooks';
import { bindTouch } from './touch';

let bound = false;

export function NativeApp({ path }: { path: string }) {
  const navigate = useNavigate();
  useGameTick();
  useEffect(() => {
    if (bound || !device.app) return;
    bound = true; // once: the phone's listeners live as long as the app
    const go = (to: string): void => void navigate({ to, replace: true });
    device.app.onActive((active) => {
      if (!active) return bridge.pause?.();
      void fetchTune().catch(() => {}); // the app may have slept past Monday
    });
    device.app.onLink((to) => void navigate({ to }));
    device.app.push.onOpen((to) => void navigate({ to }));
    startPush();
    bindTouch(() => goBack(go));
  }, [navigate]);
  useEffect(() => {
    walked(path);
    viewed(path);
  }, [path]);
  const playing = path === '/play' && S?.phase === 'play' && !S.paused;
  useEffect(() => {
    if (!playing) return;
    device.app?.keepAwake(true);
    return () => device.app?.keepAwake(false);
  }, [playing]);
  return null;
}
