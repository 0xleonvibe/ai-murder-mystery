/** Where the page, the picture and the navigation go. Decided from the size of the container only, never the device. */
export type Layout = 'wide' | 'tall' | 'short';
type Density = 'compact' | 'regular';

export interface Shape {
  layout: Layout;
  size: Density;
}

export function shapeOf(width: number, height: number): Shape {
  const size: Density = Math.min(width, height) < 600 ? 'compact' : 'regular';
  if (height > width) return { layout: 'tall', size };
  if (height < 600) return { layout: 'short', size };
  return { layout: width >= 900 ? 'wide' : 'tall', size };
}
