// Sharing a finished run: a picture of the map with the score, a Share button (the device's own share sheet) and,
// beside it, one that copies the run's link.
import { ChevronLeft, Link2, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SITE } from '../app/site';
import { roadLength, S } from '../core/state';
import { record } from '../core/storage';
import { device } from '../platform/device';
import { duelLink, runLink } from '../online/client';
import { shareCard } from '../render/shareCard';
import { useBack } from '../ui/back';
import { NotifyOffer } from '../ui/Notify';
import { Screen } from '../ui/Screen';
import { oops, toast } from '../ui/Toast';

interface Picture {
  file: File;
  url: string;
}

/** `duel`: the link is the map itself, for friends to play (online/challenge.ts), not just the picture. */
export function ShareRun({ duel, onClose }: { duel?: boolean; onClose: () => void }) {
  useBack(true, onClose);
  const [pic, setPic] = useState<Picture | null>(null);
  const road = roadLength();
  const best = road >= record.best;
  const [link, setLink] = useState<string | null>(null); // null while it is being made
  const text = duel ? `I held a road of ${road} on this map in Road. Can you beat it?` : `I held a road of ${road} through ${S.wave} ${S.wave === 1 ? 'wave' : 'waves'} in Road. Can you keep a longer one?`;

  // made as the screen opens, so it is ready when a button is tapped: browsers only share or copy right on a tap
  useEffect(() => {
    let url = '';
    let gone = false;
    // the run's own link, whose preview shows this map; the game's address if there is none (offline)
    void (duel ? duelLink : runLink)(S.log, shareCard('wide', best).toDataURL('image/png')).then((l) => {
      if (gone) return;
      if (duel && !l) {
        oops('This run can’t be a challenge right now');
        return onClose();
      }
      setLink(l ?? SITE);
    });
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

  const message = `${text} ${link}`;
  const copy = async (): Promise<void> => {
    try {
      await device.copy(message);
      toast('Link copied', 'link');
    } catch {
      oops('Could not copy');
    }
  };
  /**
   * The device's share sheet; the link is copied where there is no sheet. The run's link previews as the picture, so
   * the picture itself goes along only when the run has no link of its own (or a chat shows it twice).
   */
  const share = async (): Promise<void> => {
    const done = await device.share(message, pic && link === SITE ? pic.file : undefined);
    if (done === 'none') return copy();
    if (done === 'failed') oops('Could not share');
  };

  return (
    <Screen id="share" modal>
      <div className="shareCard">{pic && <img src={pic.url} alt={`The map of this run: a road of ${road}, wave ${S.wave}`} />}</div>
      <div className="shareBtns">
        <button className="pill" disabled={!pic || !link} onClick={() => void share()}>
          <Share2 />
          {duel ? 'Send it' : 'Share'}
        </button>
        <button className="ib" disabled={!link} aria-label="Copy link" title="Copy link" onClick={() => void copy()}>
          <Link2 size={20} />
        </button>
      </div>
      {duel && link && link !== SITE && <NotifyOffer text="Tell me when they beat it" />}
      <button className="pill ghost" onClick={onClose}>
        <ChevronLeft />
        Back
      </button>
    </Screen>
  );
}
