// The two chevrons the screens use (lucide's, inlined).
const props = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
export const ChevronLeft = () => (
  <svg {...props}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);
export const ChevronDown = () => (
  <svg {...props}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** Raw SVG markup (ui/icons.ts) as an element. */
export const Svg = ({ html }: { html: string }) => <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;
