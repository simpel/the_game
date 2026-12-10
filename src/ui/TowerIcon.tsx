// A tower as it looks on the map, drawn by the map's own code into a small canvas (browser only: the drawing
// code loads with the game).
import { useEffect, useRef } from 'react';
import type { TowerType } from '../core/types';

export function TowerIcon({ type, label }: { type: TowerType; label?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let live = true;
    void import('../ui/tray').then(({ towerIcon }) => {
      if (!live || !ref.current) return;
      const icon = towerIcon(type);
      if (label) {
        icon.setAttribute('role', 'img');
        icon.setAttribute('aria-label', label);
      }
      ref.current.replaceChildren(icon);
    });
    return () => void (live = false);
  }, [type, label]);
  return <span ref={ref} style={{ display: 'contents' }} />;
}
