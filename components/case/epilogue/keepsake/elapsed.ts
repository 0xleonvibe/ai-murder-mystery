const MINUTE_MS = 60_000;

/** So many milliseconds, in words. */
export function elapsed(ms: number): string {
  const minutes = Math.round(ms / MINUTE_MS), hours = Math.floor(minutes / 60);
  if (!minutes) return '不到一分钟';
  return [hours && `${hours} 小时`, minutes % 60 && `${minutes % 60} 分钟`].filter(Boolean).join(' ');
}
