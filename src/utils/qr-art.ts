import QRCode from 'qrcode';

/** Modules across the cleared square in the middle, where the logo sits. Odd, so it centers. */
export const LOGO_MODULES = 9;
const EYE = 7;
const DOT_RADIUS = 0.43;

export type QrArt = {
  /** Modules per side. Paths are in module units. */
  size: number;
  dots: string;
  links: string;
  /** Top-left corner of each of the three corner markers. */
  eyes: { x: number; y: number }[];
};

/**
 * A QR code drawn like the Sidebarr mark: round nodes joined by links.
 * Level H recovers up to about 30% damage, which covers the cleared center.
 */
export function qrArt(value: string): QrArt {
  const { size, data } = QRCode.create(value, { errorCorrectionLevel: 'H' }).modules;
  const logoStart = (size - LOGO_MODULES) / 2;
  const inLogo = (n: number) => n >= logoStart && n < logoStart + LOGO_MODULES;
  const inEye = (x: number, y: number) =>
    (x < EYE && y < EYE) || (x >= size - EYE && y < EYE) || (x < EYE && y >= size - EYE);
  const drawn = (x: number, y: number) =>
    x < size && y < size && data[y * size + x] === 1 && !inEye(x, y) && !(inLogo(x) && inLogo(y));

  let dots = '';
  let links = '';
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!drawn(x, y)) continue;
      const r = DOT_RADIUS;
      dots += `M${x + 0.5 - r} ${y + 0.5}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
      if (drawn(x + 1, y)) links += `M${x + 0.5} ${y + 0.5}h1`;
      if (drawn(x, y + 1)) links += `M${x + 0.5} ${y + 0.5}v1`;
    }
  }
  return {
    size,
    dots,
    links,
    eyes: [
      { x: 0, y: 0 },
      { x: size - EYE, y: 0 },
      { x: 0, y: size - EYE },
    ],
  };
}
