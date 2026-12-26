// Sliding-window limits. Counted in this process only, which is all of them: the game runs in one container.

export class RateLimit {
  private readonly max: number;
  private readonly windowMs: number;
  private readonly hits = new Map<string, number[]>();
  private nextSweep = 0;

  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }

  /** Counts one attempt, unless the key has used up its share. */
  allow(key: string, now = Date.now()): boolean {
    this.sweep(now);
    const recent = this.recent(key, now);
    if (recent.length >= this.max) {
      return false;
    }
    this.hits.set(key, [...recent, now]);
    return true;
  }

  /** Milliseconds until the next attempt can be counted. */
  wait(key: string, now = Date.now()): number {
    const recent = this.recent(key, now);
    return recent.length < this.max ? 0 : recent[recent.length - this.max] + this.windowMs - now;
  }

  /** Forgets the latest attempt, because nothing came of it. */
  giveBack(key: string): void {
    this.hits.get(key)?.pop();
  }

  private recent(key: string, now: number): number[] {
    return (this.hits.get(key) ?? []).filter(at => at > now - this.windowMs);
  }

  /** Forgets everybody who was quiet for a whole window, once per window. */
  private sweep(now: number): void {
    if (now < this.nextSweep) {
      return;
    }
    this.nextSweep = now + this.windowMs;
    for (const [key, times] of this.hits) {
      if (!times.some(at => at > now - this.windowMs)) {
        this.hits.delete(key);
      }
    }
  }
}

/** Takes a request, or what `next/headers` gives to a page. */
export function clientIp({ headers }: { headers: Headers }): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0].trim();
  return forwarded || headers.get('x-real-ip')?.trim() || 'unknown';
}
