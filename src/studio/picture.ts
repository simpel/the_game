// Takes the picture: drawn at twice its size in tiles (no graphics card limits, smooth edges), then written as a PNG
// without an alpha channel, which App Store Connect turns away even when nothing in it is see-through.
import type { drawScene, Shot } from '../render/scene';

const TILE = 1024; // of the finished picture
const FINER = 2;

export function takePicture(draw: typeof drawScene, map: HTMLCanvasElement, shot: Shot): HTMLCanvasElement {
  const { width: w, height: h } = shot;
  const out = document.createElement('canvas');
  Object.assign(out, { width: w, height: h });
  const pen = out.getContext('2d', { alpha: false });
  if (!pen) throw new Error('This browser has no room for a picture this large');
  pen.imageSmoothingQuality = 'high';
  for (let y = 0; y < h; y += TILE)
    for (let x = 0; x < w; x += TILE) {
      const [tw, th] = [Math.min(TILE, w - x), Math.min(TILE, h - y)];
      draw({ ...shot, width: w * FINER, height: h * FINER, tile: { x: x * FINER, y: y * FINER, w: tw * FINER, h: th * FINER } });
      pen.drawImage(map, 0, 0, tw * FINER, th * FINER, x, y, tw, th);
    }
  return out;
}

/** The picture at another size, halved step by step so small ones stay clean. */
export function resized(from: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  let now = from;
  while (now.width !== w) {
    const next = document.createElement('canvas');
    Object.assign(next, now.width / 2 > w ? { width: Math.ceil(now.width / 2), height: Math.ceil(now.height / 2) } : { width: w, height: h });
    const pen = next.getContext('2d', { alpha: false })!;
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(now, 0, 0, next.width, next.height);
    now = next;
  }
  return now;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let c = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  view.setUint32(data.length + 8, (c ^ 0xffffffff) >>> 0);
  return out;
}

/** An RGB PNG, marked sRGB. */
export async function png(from: HTMLCanvasElement): Promise<Blob> {
  const { width: w, height: h } = from;
  const pen = from.getContext('2d')!;
  const zip = new CompressionStream('deflate');
  const packed = new Response(zip.readable).arrayBuffer();
  const to = zip.writable.getWriter();
  let above = new Uint8Array(w * 3);
  const STEP = 128; // rows at a time, to stay small in memory
  for (let y0 = 0; y0 < h; y0 += STEP) {
    const rows = Math.min(STEP, h - y0);
    const px = pen.getImageData(0, y0, w, rows).data;
    const raw = new Uint8Array(rows * (w * 3 + 1));
    let i = 0;
    let o = 0;
    for (let y = 0; y < rows; y++) {
      raw[o++] = 2; // each row as its difference from the one above
      const row = new Uint8Array(w * 3);
      for (let x = 0; x < w * 3; x += 3, i += 4)
        for (let k = 0; k < 3; k++) raw[o++] = (row[x + k] = px[i + k]) - above[x + k];
      above = row;
    }
    await to.write(raw);
  }
  await to.close();
  const head = new Uint8Array(13);
  const view = new DataView(head.buffer);
  view.setUint32(0, w);
  view.setUint32(4, h);
  head.set([8, 2], 8); // 8 bits a channel, RGB
  return new Blob(
    [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('sRGB', new Uint8Array(1)), chunk('IDAT', new Uint8Array(await packed)), chunk('IEND', new Uint8Array())],
    { type: 'image/png' },
  );
}

export function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
