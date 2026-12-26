const SIZE = 512;

/** The back of a photograph: the paper of the case, browned from the edges. `paper` is a CSS `url(…)`. */
export async function paintReverse(ratio: number, paper: string): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = Math.round(SIZE / ratio);
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  context.fillStyle = '#dccba4';
  context.fillRect(0, 0, canvas.width, canvas.height);

  const grain = new Image();
  grain.src = /url\(["']?(.+?)["']?\)/.exec(paper)?.[1] ?? '';
  const loaded = await grain.decode().then(() => true, () => false);
  if (loaded) context.drawImage(grain, 0, 0, SIZE, SIZE);
  if (loaded && canvas.height > SIZE) context.drawImage(grain, 0, SIZE, SIZE, SIZE);

  const age = context.createRadialGradient(SIZE * 0.46, canvas.height * 0.44, SIZE * 0.12, SIZE / 2, canvas.height / 2, SIZE * 0.74);
  age.addColorStop(0, 'rgb(150 112 62 / .16)');
  age.addColorStop(1, 'rgb(94 60 26 / .52)');
  context.fillStyle = age;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}
