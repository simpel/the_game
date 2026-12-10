// A number in the DOM: rolls to each new value (NumberFlow, ui/counter.ts). The server renders the plain number,
// so the page arrives with it; the roll takes over once hydrated. React renders the first text only and never
// touches it again (a changing text child would overwrite the NumberFlow element).
import { useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react';
import { setCount } from './counter';
import * as motion from './motion';

interface Props extends HTMLAttributes<HTMLSpanElement> {
  value: number;
  prefix?: string;
  /** HUD counts: the difference floats off the button (motion.count). */
  float?: 'coin' | 'wave';
}

export function Count({ value, prefix = '', float, ...rest }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [first] = useState(() => prefix + value);
  useLayoutEffect(() => {
    if (float) motion.count(ref.current!, value, float);
    else setCount(ref.current!, value, prefix);
  }, [value, prefix, float]);
  return (
    <span ref={ref} {...rest}>
      {first}
    </span>
  );
}
