// The apps' over-the-air update as a component sees it (platform/update.ts); null on the website.
import { useSyncExternalStore } from 'react';
import { device, type Updates } from '../platform/device';

const key = (): string => (device.updates ? `${device.updates.state} ${device.updates.sim}` : '');

export function useUpdate(): Updates | null {
  useSyncExternalStore((fn) => device.updates?.onChange(fn) ?? (() => {}), key, () => '');
  return device.updates;
}
