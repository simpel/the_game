// Sending a link: the device's own share sheet, or a copy where there is none.
import { toast } from './Toast';

export async function sendLink(text: string, link: string): Promise<void> {
  const message = `${text} ${link}`;
  try {
    if (navigator.share) await navigator.share({ text: message });
    else {
      await navigator.clipboard.writeText(message);
      toast('Link copied');
    }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast('Could not share'); // closing the sheet is no error
  }
}
