// The apps only: wires the phone to the game (back, background, links, the screen kept on) and the touches each
// platform expects (ui/touch.ts). Draws nothing.
import { useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { bridge } from '../app/bridge';
import { S } from '../core/state';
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
    const back = (): void => goBack(go);
    device.app.onBack(back);
    device.app.onActive((active) => active || bridge.pause?.());
    device.app.onLink((to) => void navigate({ to }));
    bindTouch(back);
  }, [navigate]);
  useEffect(() => walked(path), [path]);
  const playing = path === '/play' && S?.phase === 'play' && !S.paused;
  useEffect(() => {
    if (!playing) return;
    device.app?.keepAwake(true);
    return () => device.app?.keepAwake(false);
  }, [playing]);
  return null;
}
