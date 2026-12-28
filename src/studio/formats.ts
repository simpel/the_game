// The pictures the studio makes, at the sizes Apple asks for (App Store Connect help: Screenshot specifications,
// Creative assets specifications, In-app event media; checked December 2026).

export interface Format {
  id: string;
  name: string;
  w: number;
  h: number;
  note: string;
  /** The middle part Apple never crops or covers, in the picture's pixels. */
  safe?: { w: number; h: number };
  /** The same picture again at other sizes: [file name, side]. */
  also?: [string, number][];
  /** A device's screen: its pixels per point, and how far down the game's buttons start, in points. */
  screen?: { scale: number; top: number };
}

export const FORMATS: Format[] = [
  {
    id: 'icon', name: 'App icon', w: 1024, h: 1024, note: 'Apple rounds the corners itself',
    also: [['AppIcon-512@2x', 1024], ['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180], ['favicon', 96]],
  },
  { id: 'iphone', name: 'iPhone screenshot', w: 1206, h: 2622, note: 'iPhone with Dynamic Island (medium display), the one the App Store asks for', screen: { scale: 3, top: 62 } },
  { id: 'ipad', name: 'iPad screenshot', w: 2064, h: 2752, note: '13-inch; used for every iPad', screen: { scale: 2, top: 24 } },
  { id: 'duoOuter', name: 'iPhone Duo, outer', w: 1398, h: 2034, note: 'iPhone Duo folded', screen: { scale: 3, top: 40 } },
  { id: 'duoInner', name: 'iPhone Duo, inner', w: 2007, h: 2853, note: 'iPhone Duo opened', screen: { scale: 3, top: 40 } },
  { id: 'header', name: 'App Store header', w: 3840, h: 1646, note: 'Top of the product page. Keep what matters inside the frame', safe: { w: 1646, h: 661 } },
  { id: 'promo', name: 'Promo image', w: 5244, h: 2950, note: 'Universal asset, for App Store features' },
  { id: 'search', name: 'Search result', w: 3840, h: 2560, note: 'Shown in App Store search' },
  { id: 'event', name: 'Event card', w: 3840, h: 2160, note: 'In-app event' },
  { id: 'eventPage', name: 'Event page', w: 2160, h: 3840, note: 'In-app event, opened' },
  { id: 'link', name: 'Link preview', w: 1200, h: 630, note: 'The website shared in a chat (og.png)' },
];
export const formatOf = (id: string): Format => FORMATS.find((f) => f.id === id) ?? FORMATS[0];
