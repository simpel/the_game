// A number in the DOM: rolls to each new value (NumberFlow, ui/counter.ts). The server renders the plain number,
// so the page arrives with it; the roll takes over once hydrated. React renders the first text only and never
// touches it again (a changing text child would overwrite the NumberFlow element).
// With `from`, the page arrives showing `from` and rolls up to `value` once hydrated, `delay` ms later (a count-up).
import { useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react';
import { setCount } from './counter';

interface Props extends HTMLAttributes<HTMLSpanElement> {
  value: number;
  prefix?: string;
  from?: number;
  delay?: number;
}

export function Count({ value, prefix = '', from, delay = 0, ...rest }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [first] = useState(() => prefix + (from ?? value));
  const started = useRef(from == null);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (started.current) return setCount(el, value, prefix);
    setCount(el, from!, prefix);
    const id = setTimeout(() => {
      started.current = true;
      setCount(el, value, prefix);
    }, delay);
    return () => clearTimeout(id);
  }, [value, prefix]);
  return (
    <span ref={ref} {...rest}>
      {first}
    </span>
  );
}
