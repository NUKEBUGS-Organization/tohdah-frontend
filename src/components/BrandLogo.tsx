import { Box } from '@mantine/core';
import { Link } from 'react-router-dom';

type BrandLogoProps = {
  /** `navy` for light backgrounds, `white` for dark backgrounds. */
  tone?: 'navy' | 'white';
  /** `full` = pin + "Tohdah™" wordmark, `mark` = pin icon only. */
  kind?: 'full' | 'mark';
  /** Rendered height in px; width follows the image's aspect ratio. */
  h?: number;
  /** When set, the logo links to this route. */
  to?: string;
};

export function BrandLogo({ tone = 'navy', kind = 'full', h = 40, to }: BrandLogoProps) {
  const img = (
    <img
      src={`/brand/${kind === 'full' ? 'logo' : 'mark'}-${tone}.png`}
      alt="Tohdah"
      height={h}
      style={{ height: h, width: 'auto', display: 'block' }}
      draggable={false}
    />
  );
  if (!to) return img;
  return (
    <Box component={Link} to={to} style={{ display: 'inline-block', lineHeight: 0 }} aria-label="Tohdah home">
      {img}
    </Box>
  );
}
