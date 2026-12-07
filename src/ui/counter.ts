// Animated counts (NumberFlow): every number the player gains or spends rolls to its new value,
// digits spinning up when it grows and down when it shrinks. `continuous` makes it count through the numbers in
// between (9 → 10 rolls on like a counter, the ones digit doesn't spin back to 0 on its own). DOM only, like the rest of ui/.
import NumberFlow, * as numberFlow from 'number-flow';

// number-flow 0.6.2 exports `continuous` at runtime, but ships without its plugins.d.ts, so TypeScript can't see it
const { continuous } = numberFlow as unknown as { continuous: NonNullable<NumberFlow['plugins']>[number] };

const TIMING = { duration: 1200, easing: 'cubic-bezier(.2,1.15,.4,1)' }; // slow and readable, a touch of overshoot

/** Shows `value` in `el`, rolling from the last value shown there. `prefix` (e.g. '+') sits before the digits. */
export function setCount(el: HTMLElement, value: number, prefix = ''): void {
  let flow = el.querySelector('number-flow') as NumberFlow | null;
  if (!flow) {
    el.textContent = '';
    flow = document.createElement('number-flow') as NumberFlow;
    flow.transformTiming = TIMING;
    flow.spinTiming = TIMING;
    flow.opacityTiming = { duration: 300, easing: 'ease-out' };
    flow.numberPrefix = prefix;
    flow.plugins = [continuous];
    el.append(flow);
    flow.update(value); // the first value appears without a roll
    return;
  }
  if (flow.numberPrefix !== prefix) flow.numberPrefix = prefix;
  if (flow.value !== value) flow.update(value);
}
