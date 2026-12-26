// Draws a ring in red pencil: a picture of a pencil line, cut into slices and led round. However large the ring, its
// stroke is as thick as any other. A picture of a ring would grow fat with it.

/** `height`: css px of the whole picture, of which the line takes up the middle fifth. */
const LINE = { src: '/ui/pencil-line.webp', height: 19 };
const COLOUR = 'rgb(222 66 42)';
/** Radians. From the upper left once round and on, so that the ends cross. */
const START = -2.35, WAY = Math.PI * 2.4;
/** Css px. */
const SLICE = 3, MARGIN = 3;

let line: Promise<HTMLImageElement> | undefined;

function pencil(): Promise<HTMLImageElement> {
  const picture = new Image();
  picture.src = LINE.src;
  return picture.decode().then(() => picture);
}

/** Fills the canvas, whatever its size on the page. */
export async function drawRing(canvas: HTMLCanvasElement): Promise<void> {
  line ??= pencil();
  const picture = await line.catch(() => (line = undefined)), context = canvas.getContext('2d');
  if (!picture || !context) return;
  const { clientWidth: width, clientHeight: height } = canvas, density = Math.min(devicePixelRatio || 1, 2);
  [canvas.width, canvas.height] = [width * density, height * density];
  const across = width / 2 - MARGIN, down = height / 2 - MARGIN;
  const at = (s: number) => {
    const angle = START + s * WAY, reach = 0.92 + s * 0.08 + Math.sin(angle * 1.6 + 1) * 0.025;
    return { x: width / 2 + Math.cos(angle) * reach * across, y: height / 2 + Math.sin(angle) * reach * down };
  };
  const slices = Math.ceil((Math.PI * 1.2 * (across + down)) / SLICE), scale = picture.naturalHeight / LINE.height;
  for (let i = 0, from = at(0), run = 0; i < slices; i++) {
    const s = (i + 1) / slices, to = at(s), length = Math.hypot(to.x - from.x, to.y - from.y), angle = Math.atan2(to.y - from.y, to.x - from.x);
    // It comes down quickly and is lifted off in passing.
    const pressed = LINE.height * Math.min(1, 0.6 + s * 8, 0.25 + (1 - s) * 7);
    context.setTransform(Math.cos(angle) * density, Math.sin(angle) * density, -Math.sin(angle) * density, Math.cos(angle) * density, from.x * density, from.y * density);
    context.drawImage(picture, (run * scale) % (picture.naturalWidth - SLICE * 2 * scale), 0, length * scale, picture.naturalHeight, -0.3, -pressed / 2, length + 0.6, pressed);
    [from, run] = [to, run + length];
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = 'source-atop';
  context.fillStyle = COLOUR;
  context.fillRect(0, 0, canvas.width, canvas.height);
}
