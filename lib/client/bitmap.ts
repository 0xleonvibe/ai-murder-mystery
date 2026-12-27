/**
 * A picture for a canvas, decoded beside the main thread: an <img> that is drawn on one is decoded a second time, where
 * everything else has to wait for it. null: it could not be had.
 */
export async function loadBitmap(src: string, options?: ImageBitmapOptions): Promise<ImageBitmap | null> {
  try {
    const response = await fetch(src);
    return response.ok ? await createImageBitmap(await response.blob(), options) : null;
  } catch {
    return null;
  }
}
