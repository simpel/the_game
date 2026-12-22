// A finished run's own link (/r/<id>): its page and the picture chats and social media show for it. The picture is
// drawn on the player's device (render/shareCard.ts) and kept as sent; the numbers come from the posted run.
import { createServerFn } from '@tanstack/react-start';
import { prisma } from '../db/prisma.server';

/** The preview picture's size, what link previews are made for (src/routes/__root.tsx names the same). */
export const PREVIEW = { width: 1200, height: 630 };
const MAX_BYTES = 400_000; // also a check in the database
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32, none that look alike

/** Only a PNG of the preview's size is kept. */
function readPicture(base64: unknown): Uint8Array<ArrayBuffer> {
  if (typeof base64 !== 'string' || base64.length > MAX_BYTES * 1.4) throw new Error('Bad picture');
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  if (bytes.length < 33 || bytes.length > MAX_BYTES || PNG.some((b, i) => bytes[i] !== b)) throw new Error('Bad picture');
  const size = new DataView(bytes.buffer);
  if (size.getUint32(16) !== PREVIEW.width || size.getUint32(20) !== PREVIEW.height) throw new Error('Bad picture');
  return bytes;
}

const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => LETTERS[b % 32]).join('');

/** Runs the verifier refused have no page: their score wasn't played. */
const REFUSED = ['mismatch', 'invalid'];

/**
 * The link's id for a posted run, made on the first call (the picture never changes after). Knowing the run's client
 * id, made on the device that played it and never shown to others, is the right to share it. Null: no such run.
 */
export const shareRun = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const { client_id, image } = (d ?? {}) as { client_id?: unknown; image?: unknown };
    if (typeof client_id !== 'string' || !UUID.test(client_id)) throw new Error('Bad run');
    readPicture(image);
    return { client_id, image: image as string };
  })
  .handler(async ({ data }): Promise<string | null> => {
    const run = await prisma.run.findUnique({ where: { clientId: data.client_id }, select: { id: true, verify: true } });
    if (!run || REFUSED.includes(run.verify)) return null;
    // a second call at the same moment finds the first one's row
    await prisma.share.createMany({ data: [{ id: newId(), runId: run.id, image: readPicture(data.image) }], skipDuplicates: true });
    return (await prisma.share.findUnique({ where: { runId: run.id }, select: { id: true } }))?.id ?? null;
  });

export interface SharedRun {
  id: string;
  road: number;
  wave: number;
}

export const fetchShare = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ({ id: String((d as { id?: unknown })?.id ?? '').slice(0, 32) }))
  .handler(async ({ data: { id } }): Promise<SharedRun | null> => {
    const s = await prisma.share.findUnique({ where: { id }, select: { run: { select: { road: true, wave: true, verify: true } } } });
    return s && !REFUSED.includes(s.run.verify) ? { id, road: s.run.road, wave: s.run.wave } : null;
  });
