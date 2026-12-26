import { Art } from '@/components/kit';
import type { ImageAsset } from '@/types/case';

import './shell.css';

interface BackdropProps {
  /** Without a picture only the light of the lamp is there. */
  asset?: ImageAsset;
  blur?: boolean;
  /** 0–1, how much of the night lies over it. */
  dim?: number;
}

/** What lies behind everything else. It stays when the pages on it are changed. */
export function Backdrop({ asset, blur, dim }: BackdropProps) {
  if (!asset) return <div aria-hidden className="classic-backdrop-bare" />;
  return <Art asset={asset} blur={blur} dim={dim} />;
}
