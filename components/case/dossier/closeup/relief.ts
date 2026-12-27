// Draws a cut-out picture as a thing: stretched over a low relief and lit again while it is turned. On the graphics
// chip, because parts of one picture that move at different speeds cannot be had from HTML.

import { clamp } from '@/lib/math';

import { CELLS, type Body } from './body';
import { DEPTH, EYE, pivotOf, scaleOf, sizeOf, type Pose, type Seat } from './pose';

export interface Relief {
  draw: (pose: Pose, place: Seat) => void;
  dispose: () => void;
}

const VERTEX = `
attribute vec2 a_uv;
attribute float a_height;
attribute vec2 a_slope;
uniform vec2 u_screen, u_middle, u_half, u_pivot;
uniform vec4 u_turn;
uniform float u_size, u_scale;
varying vec2 v_uv;
varying vec3 v_at, v_still, v_normal, v_rest;

vec3 turned(vec3 p) {
  float depth = p.z * u_turn.y - p.x * u_turn.x;
  return vec3(p.x * u_turn.y + p.z * u_turn.x, p.y * u_turn.w + depth * u_turn.z, depth * u_turn.w - p.y * u_turn.z);
}

void main() {
  v_still = vec3((a_uv - u_pivot) * 2. * u_half / u_size, a_height * ${DEPTH.toFixed(3)});
  v_rest = normalize(vec3(-a_slope, 1.));
  v_at = turned(v_still);
  v_normal = turned(v_rest);
  v_uv = a_uv;
  float w = 1. - v_at.z / ${EYE.toFixed(3)};
  vec2 at = u_middle * w + v_at.xy * u_size * u_scale;
  gl_Position = vec4(at.x / u_screen.x, -at.y / u_screen.y, -v_at.z * .5 * w, w);
}`;

/*
 * The picture has its light painted in, so lying still it is shown as it is. Only the difference counts: how much more or
 * less of the lamp a place gets than it did at rest, and the gloss that wanders over it.
 */
const FRAGMENT = `
precision highp float;
uniform sampler2D u_front, u_back;
uniform vec2 u_texel;
uniform float u_reverse, u_gloss, u_polish, u_relief, u_near;
varying vec2 v_uv;
varying vec3 v_at, v_still, v_normal, v_rest;

const vec3 LAMP = vec3(-.62, -.8, 1.2);
const vec3 GREY = vec3(.3, .59, .11);

float lit(vec3 normal, vec3 at) { return max(dot(normal, normalize(LAMP - at)), 0.); }
float shine(vec3 normal, vec3 at) { return pow(max(dot(normal, normalize(normalize(LAMP - at) + vec3(0., 0., 1.))), 0.), u_polish); }

void main() {
  vec4 front = texture2D(u_front, v_uv);
  if (front.a < .01) discard;
  vec2 dx = vec2(u_texel.x * 1.5, 0.), dy = vec2(0., u_texel.y * 1.5);
  vec3 left = texture2D(u_front, v_uv - dx).rgb, right = texture2D(u_front, v_uv + dx).rgb;
  vec3 above = texture2D(u_front, v_uv - dy).rgb, below = texture2D(u_front, v_uv + dy).rgb;
  vec3 colour = front.rgb / front.a;
  vec3 bump = vec3(dot(left - right, GREY), dot(above - below, GREY), 0.) * u_relief;
  if (u_reverse > .5) {
    colour = texture2D(u_back, vec2(1. - v_uv.x, v_uv.y)).rgb;
    bump = vec3(0.);
  } else {
    // Enlarged past its own pixels it is drawn a little crisper, with some tooth.
    vec3 around = (left + right + above + below) * .25 / front.a;
    colour += (colour - around) * u_near * .7;
    colour += (fract(sin(dot(floor(v_uv * 2600.), vec2(12.9898, 78.233))) * 43758.5453) - .5) * .05 * u_near;
  }
  float side = u_reverse > .5 ? -1. : 1.;
  vec3 normal = normalize(v_normal * side + bump), rest = normalize(v_rest + bump);
  float light = 1. + 1.35 * (lit(normal, v_at) - lit(rest, v_still));
  float gloss = max(shine(normal, v_at) - shine(rest, v_still) * .7, 0.) * u_gloss * (.4 + .9 * dot(colour, GREY));
  gl_FragColor = vec4(clamp(colour * light + gloss * vec3(1., .88, .66), 0., 1.), 1.) * front.a;
}`;

const UNIFORMS = ['screen', 'middle', 'half', 'pivot', 'turn', 'size', 'scale', 'front', 'back', 'texel', 'reverse', 'gloss', 'polish', 'relief', 'near'] as const;
type Uniforms = Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

/** What it is made of decides how the lamp glides over it. */
const SURFACES = {
  solid: { gloss: 0.42, polish: 34, relief: 1.6 },
  paper: { gloss: 0.3, polish: 9, relief: 0.5 },
};

interface Material {
  /** With its colours multiplied by their opacity already, as they are blended. */
  picture: ImageBitmap;
  body: Body;
  /** The other side of a photograph. */
  back?: HTMLCanvasElement;
  surface: keyof typeof SURFACES;
}

/**
 * Puts its canvas into `host` as soon as there is something on it, and only as long as there is: without a canvas in
 * there the plain picture is shown. null when the device cannot do it at all.
 */
export function createRelief(host: HTMLElement, material: Material): Relief | null {
  const canvas = document.createElement('canvas');
  const options: WebGLContextAttributes = { premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' };
  // The second version can shrink pictures of any size without flicker.
  const gl = (canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options)) as WebGLRenderingContext | null;
  if (!gl) return null;
  let at = prepare(gl, material);
  if (!at) return null;
  let last: [Pose, Seat] | undefined;

  const draw = (pose: Pose, place: Seat) => {
    last = [pose, place];
    if (!at || gl.isContextLost()) return;
    if (!canvas.isConnected) host.append(canvas);
    const density = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * density), height = Math.round(canvas.clientHeight * density);
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const pivot = pivotOf(place.body), size = sizeOf(place);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(at.screen, canvas.clientWidth / 2, canvas.clientHeight / 2);
    gl.uniform2f(at.middle, place.cx + pose.x - canvas.clientWidth / 2, place.cy + pose.y - canvas.clientHeight / 2);
    gl.uniform2f(at.half, place.halfWidth, place.halfHeight);
    gl.uniform2f(at.pivot, pivot.u, pivot.v);
    gl.uniform4f(at.turn, Math.sin(pose.yaw), Math.cos(pose.yaw), Math.sin(pose.pitch), Math.cos(pose.pitch));
    gl.uniform1f(at.size, size);
    gl.uniform1f(at.scale, scaleOf(pose));
    gl.uniform1f(at.reverse, Math.cos(pose.yaw) < 0 ? 1 : 0);
    gl.uniform1f(at.near, clamp(pose.zoom - 1, 0, 1));
    gl.drawElements(gl.TRIANGLES, CELLS * CELLS * 6, gl.UNSIGNED_SHORT, 0);
  };

  // A tablet takes the graphics chip away from pages in the background, and hands it back empty or not at all.
  const listening = new AbortController(), { signal } = listening;
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    canvas.remove();
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => {
    at = prepare(gl, material);
    if (last) draw(...last);
  }, { signal });

  return {
    draw,
    dispose: () => {
      listening.abort();
      canvas.remove();
      // Safari keeps the memory of a page's last sixteen of them otherwise.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

function prepare(gl: WebGLRenderingContext, { picture, body, back, surface }: Material): Uniforms | null {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const { nodes, triangles } = mesh(body);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, nodes, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
  let offset = 0;
  for (const [name, length] of [['a_uv', 2], ['a_height', 1], ['a_slope', 2]] as const) {
    const attribute = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, length, gl.FLOAT, false, FLOATS * 4, offset * 4);
    offset += length;
  }

  const at = Object.fromEntries(UNIFORMS.map(name => [name, gl.getUniformLocation(program, `u_${name}`)])) as Uniforms;
  load(gl, 0, picture);
  if (back) load(gl, 1, back);
  gl.uniform1i(at.front, 0);
  gl.uniform1i(at.back, back ? 1 : 0);
  gl.uniform2f(at.texel, 1 / picture.width, 1 / picture.height);
  const { gloss, polish, relief } = SURFACES[surface];
  gl.uniform1f(at.gloss, gloss);
  gl.uniform1f(at.polish, polish);
  gl.uniform1f(at.relief, relief);

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return at;
}

function load(gl: WebGLRenderingContext, unit: number, source: TexImageSource): void {
  const shrinks = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, shrinks ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (shrinks) gl.generateMipmap(gl.TEXTURE_2D);
}

const FLOATS = 5;

/** The grid the picture is stretched over: place, height and slope of every node. */
function mesh({ ratio, heights }: Body): { nodes: Float32Array; triangles: Uint16Array } {
  const row = CELLS + 1;
  const nodes = new Float32Array(row * row * FLOATS), triangles = new Uint16Array(CELLS * CELLS * 6);
  // Height and size are in the same measure, so the slope depends on the shape of the picture only.
  const across = Math.min(1, ratio), down = Math.min(1, 1 / ratio);
  const height = (x: number, y: number) => heights[clamp(y, 0, CELLS) * row + clamp(x, 0, CELLS)] * DEPTH;
  let n = 0, t = 0;
  for (let y = 0; y < row; y += 1) {
    for (let x = 0; x < row; x += 1) {
      const slopes = [((height(x + 1, y) - height(x - 1, y)) * CELLS) / 2 / across, ((height(x, y + 1) - height(x, y - 1)) * CELLS) / 2 / down];
      nodes.set([x / CELLS, y / CELLS, height(x, y) / DEPTH, ...slopes], n);
      n += FLOATS;
      if (x === CELLS || y === CELLS) continue;
      const a = y * row + x, b = a + 1, c = a + row, d = c + 1;
      triangles.set([a, c, b, b, c, d], t);
      t += 6;
    }
  }
  return { nodes, triangles };
}
