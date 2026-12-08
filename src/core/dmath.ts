// Math the rules can use: the same bits in every JavaScript engine. `+ - * /`, `Math.sqrt`, `floor`,
// `round` are exact IEEE operations everywhere, but `Math.sin`, `cos`, `atan2`, `hypot`, `pow` and `**`
// may differ in the last bit between Chrome, Safari and Firefox. A run played on an iPhone is replayed in
// Node, and one bit off grows into a different game over thousands of steps, so the simulation uses these.
// Cosmetic code (drawing, effects) can keep Math.*.
// sin, cos and atan are Cephes's (Stephen L. Moshier), built only from exact operations.

const PIO4 = Math.PI / 4;
const PIO2 = Math.PI / 2;
const DP1 = 7.85398125648498535156e-1;
const DP2 = 3.77489470793079817668e-8;
const DP3 = 2.69515142907905952645e-15;
const SINCOF = [1.58962301576546568060e-10, -2.50507477628578072866e-8, 2.75573136213857245213e-6, -1.98412698295895385996e-4, 8.33333333332211858878e-3, -1.66666666666666307295e-1];
const COSCOF = [-1.13585365213876817300e-11, 2.08757008419747316778e-9, -2.75573141792967388112e-7, 2.48015872888517045348e-5, -1.38888888888730564116e-3, 4.16666666666665929218e-2];

/** Horner: coefficients highest degree first. */
function poly(x: number, c: readonly number[]): number {
  let r = c[0];
  for (let i = 1; i < c.length; i++) r = r * x + c[i];
  return r;
}

/** x reduced to [-π/4, π/4] and its octant (0..7, even after rounding up). */
function reduce(x: number): [number, number] {
  let y = Math.floor(x / PIO4);
  let j = y - 8 * Math.floor(y / 8);
  if (j & 1) {
    j++;
    y++;
  }
  return [x - y * DP1 - y * DP2 - y * DP3, j & 7];
}

export function sin(x: number): number {
  let sign = 1;
  if (x < 0) {
    x = -x;
    sign = -1;
  }
  let [z, j] = reduce(x);
  if (j > 3) {
    sign = -sign;
    j -= 4;
  }
  const zz = z * z;
  const r = j === 1 || j === 2 ? 1 - zz / 2 + zz * zz * poly(zz, COSCOF) : z + z * zz * poly(zz, SINCOF);
  return sign < 0 ? -r : r;
}

export function cos(x: number): number {
  let sign = 1;
  if (x < 0) x = -x;
  let [z, j] = reduce(x);
  if (j > 3) {
    j -= 4;
    sign = -sign;
  }
  if (j > 1) sign = -sign;
  const zz = z * z;
  const r = j === 1 || j === 2 ? z + z * zz * poly(zz, SINCOF) : 1 - zz / 2 + zz * zz * poly(zz, COSCOF);
  return sign < 0 ? -r : r;
}

const ATAN_P = [-8.750608600031904122785e-1, -1.615753718733365076637e1, -7.500855792314704667340e1, -1.228866684490136173410e2, -6.485021904942025371773e1];
const ATAN_Q = [1, 2.485846490142306297962e1, 1.650270098316988542046e2, 4.328810604912902668951e2, 4.853903996359136964868e2, 1.945506571482613964425e2];
const T3P8 = 2.41421356237309504880; // tan(3π/8)
const MOREBITS = 6.123233995736765886130e-17;

export function atan(x: number): number {
  let sign = 1;
  if (x < 0) {
    x = -x;
    sign = -1;
  }
  let y = 0;
  let extra = 0;
  if (x > T3P8) {
    y = PIO2;
    extra = MOREBITS;
    x = -1 / x;
  } else if (x > 0.66) {
    y = PIO4;
    extra = 0.5 * MOREBITS;
    x = (x - 1) / (x + 1);
  }
  const zz = x * x;
  const z = x * ((zz * poly(zz, ATAN_P)) / poly(zz, ATAN_Q)) + x + extra;
  return sign * (y + z);
}

export function atan2(y: number, x: number): number {
  if (x === 0) return y > 0 ? PIO2 : y < 0 ? -PIO2 : 0;
  const z = atan(y / x);
  return x > 0 ? z : y >= 0 ? z + Math.PI : z - Math.PI;
}

/** Length of (x, y): exact operations only (Math.hypot's rounding is up to the engine). */
export const hypot = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** b to a whole power n, by multiplying. */
export function ipow(b: number, n: number): number {
  let r = 1;
  for (let i = 0; i < Math.abs(n); i++) r *= b;
  return n < 0 ? 1 / r : r;
}
