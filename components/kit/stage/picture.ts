/** Loaded, and ready to be drawn. Rejects if the picture is not to be had. */
export async function decoded(picture: HTMLImageElement): Promise<HTMLImageElement> {
  try {
    await picture.decode();
  } catch (refusal) {
    // Short of memory, a browser may refuse to decode ahead a picture that it can very well show.
    if (!picture.naturalWidth) throw refusal;
  }
  return picture;
}

export function loadPicture(src: string): Promise<HTMLImageElement> {
  const picture = new Image();
  picture.src = src;
  return decoded(picture);
}
