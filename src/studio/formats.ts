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
}

export const FORMATS: Format[] = [
  {
    id: 'icon', name: 'App icon', w: 1024, h: 1024, note: 'Apple rounds the corners itself',
    also: [['AppIcon-512@2x', 1024], ['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180], ['favicon', 96]],
  },
  { id: 'iphone', name: 'iPhone screenshot', w: 1320, h: 2868, note: '6.9-inch; used for every iPhone' },
  { id: 'ipad', name: 'iPad screenshot', w: 2064, h: 2752, note: '13-inch; used for every iPad' },
  { id: 'header', name: 'App Store header', w: 3840, h: 1646, note: 'Top of the product page. Keep what matters inside the frame', safe: { w: 1646, h: 661 } },
  { id: 'promo', name: 'Promo image', w: 5244, h: 2950, note: 'Universal asset, for App Store features' },
  { id: 'search', name: 'Search result', w: 3840, h: 2560, note: 'Shown in App Store search' },
  { id: 'event', name: 'Event card', w: 3840, h: 2160, note: 'In-app event' },
  { id: 'eventPage', name: 'Event page', w: 2160, h: 3840, note: 'In-app event, opened' },
  { id: 'link', name: 'Link preview', w: 1200, h: 630, note: 'The website shared in a chat (og.png)' },
];
export const formatOf = (id: string): Format => FORMATS.find((f) => f.id === id) ?? FORMATS[0];
