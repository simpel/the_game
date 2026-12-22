// Sharing a finished run: a picture of the map with the score, and the ways to send it on. The phone's own share
// sheet where there is one; copying or saving the picture, or copying the text and link, anywhere.
import { ChevronLeft, Copy, Download, Link2, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SITE } from '../app/site';
import { roadLength, S } from '../core/state';
import { record } from '../core/storage';
import { runLink } from '../online/client';
import { shareCard } from '../render/shareCard';
import { Screen } from '../ui/Screen';
import { toast } from '../ui/Toast';

interface Picture {
  file: File;
  url: string;
}

export function ShareRun({ onClose }: { onClose: () => void }) {
  const [pic, setPic] = useState<Picture | null>(null);
  const road = roadLength();
  const best = road >= record.best;
  const [link, setLink] = useState<string | null>(null); // null while it is being made
  const text = `I held a road of ${road} through ${S.wave} ${S.wave === 1 ? 'wave' : 'waves'} in Road. Can you keep a longer one?`;

  // made as the screen opens, so it is ready when a button is tapped: browsers only share or copy right on a tap
  useEffect(() => {
    let url = '';
    let gone = false;
    // the run's own link, whose preview shows this map; the game's address if there is none (offline)
    void runLink(S.log, shareCard('wide', best).toDataURL('image/png')).then((l) => gone || setLink(l ?? SITE));
    shareCard('tall', best).toBlob((blob) => {
      if (!blob || gone) return;
      url = URL.createObjectURL(blob);
      setPic({ file: new File([blob], `road-${road}.png`, { type: 'image/png' }), url });
    }, 'image/png');
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  const canShare = !!pic && !!link && !!navigator.canShare?.({ files: [pic.file] });
  const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

  const share = async (): Promise<void> => {
    try {
      await navigator.share({ files: [pic!.file], text: `${text} ${link}` });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Could not share: try saving the image'); // closing the sheet is no error
    }
  };
  const copy = async (what: () => Promise<void>, done: string): Promise<void> => {
    try {
      await what();
      toast(done);
    } catch {
      toast('Could not copy');
    }
  };

  return (
    <Screen id="share" modal>
      <div className="shareCard">{pic && <img src={pic.url} alt={`The map of this run: a road of ${road}, wave ${S.wave}`} />}</div>
      {canShare && (
        <button className="pill" onClick={() => void share()}>
          <Share2 />
          Share
        </button>
      )}
      <div className="shareMore">
        {canCopy && (
          <button
            className="pill sec"
            disabled={!pic}
            onClick={() => void copy(() => navigator.clipboard.write([new ClipboardItem({ 'image/png': pic!.file })]), 'Image copied')}
          >
            <Copy />
            Copy image
          </button>
        )}
        <a className="pill sec" href={pic?.url} download={pic?.file.name} aria-disabled={!pic}>
          <Download />
          Save image
        </a>
        <button className="pill sec" disabled={!link} onClick={() => void copy(() => navigator.clipboard.writeText(`${text} ${link}`), 'Link copied')}>
          <Link2 />
          Copy link
        </button>
      </div>
      <button className="pill ghost" onClick={onClose}>
        <ChevronLeft />
        Back
      </button>
    </Screen>
  );
}
