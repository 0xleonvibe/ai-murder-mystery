// Watches Web Audio from the outside. The lab and scripts/e2e/device.mjs need to see what the browser is really told to
// do, not what lib/client/audio.ts believes. Importing it is enough, as long as no gesture has created a context yet.

interface SpiedSource {
  /** Seconds in the file: its length, the loop, and the position it was started at. */
  length: number;
  loop: [number, number] | null;
  from: number;
  /** Index into `contexts()` and the clock of that context at the start. */
  context: number;
  clock: number;
  /** Milliseconds of performance.now(): the start, and when a stop that has been ordered takes effect. */
  startedAt: number;
  silentAt: number | null;
}

const contexts: AudioContext[] = [];
const meters = new WeakMap<BaseAudioContext, AnalyserNode>();
/** Every source ever started, oldest first. */
const history: SpiedSource[] = [];
/** The ones that have not ended. */
const sounding = new Map<AudioScheduledSourceNode, SpiedSource>();

/** The last 0.7 seconds of what left the newest context for the speaker. */
function record(): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(32768);
  const context = contexts.at(-1);
  if (context?.state === 'running') meters.get(context)?.getFloatTimeDomainData(samples);
  return samples;
}

/** Loudness right now, 0–1. */
function level(): number {
  const latest = record().subarray(-2048);
  return Math.sqrt(latest.reduce((sum, sample) => sum + sample * sample, 0) / latest.length);
}

export const audioSpy = {
  contexts: () => contexts.map(({ state, currentTime, sampleRate }) => ({ state, currentTime, sampleRate })),
  history,
  sounding,
  record,
  level,
};

function install(): void {
  window.AudioContext = class SpiedContext extends AudioContext {
    constructor(options?: AudioContextOptions) {
      super(options);
      contexts.push(this);
      meters.set(this, new AnalyserNode(this, { fftSize: 32768 }));
    }
  };

  type Connect = (this: AudioNode, target: AudioNode | AudioParam, ...rest: number[]) => AudioNode;
  const connect = AudioNode.prototype.connect as Connect;
  const spiedConnect: Connect = function spied(target, ...rest) {
    const meter = target === this.context.destination ? meters.get(this.context) : undefined;
    if (meter) connect.call(this, meter);
    return connect.call(this, target, ...rest);
  };
  AudioNode.prototype.connect = spiedConnect as typeof AudioNode.prototype.connect;

  const { start } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function spied(when = 0, offset = 0) {
    const source: SpiedSource = {
      length: this.buffer?.duration ?? 0,
      loop: this.loop ? [this.loopStart, this.loopEnd] : null,
      from: offset,
      context: contexts.indexOf(this.context as AudioContext),
      clock: this.context.currentTime,
      startedAt: performance.now(),
      silentAt: null,
    };
    history.push(source);
    sounding.set(this, source);
    this.addEventListener('ended', () => sounding.delete(this));
    start.call(this, when, offset);
  };

  const { stop } = AudioScheduledSourceNode.prototype;
  AudioScheduledSourceNode.prototype.stop = function spied(when = 0) {
    const source = sounding.get(this);
    if (source) source.silentAt = performance.now() + Math.max(0, when - this.context.currentTime) * 1000;
    stop.call(this, when);
  };
}

if (typeof window !== 'undefined' && window.AudioContext) install();
