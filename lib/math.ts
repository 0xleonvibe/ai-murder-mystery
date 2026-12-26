/** If the limits cross, the lower one holds. */
export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(value, high));

export const wait = (ms: number): Promise<void> => new Promise(resolve => { setTimeout(resolve, ms); });
