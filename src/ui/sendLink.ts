// Sending a link: the device's own share sheet, or a copy where there is none.
import { device } from '../platform/device';
import { oops, toast } from './Toast';

export async function sendLink(text: string, link: string): Promise<void> {
  const message = `${text} ${link}`;
  let done = await device.share(message);
  if (done === 'none') {
    done = await device.copy(message).then(() => 'sent' as const, () => 'failed' as const);
    if (done === 'sent') toast('Link copied', 'link');
  }
  if (done === 'failed') oops('Could not share');
}
