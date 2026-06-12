/**
 * Cheap UTF-8 byte counting + rough token estimate.
 *
 * Token estimate: bytes / 4 — the conventional "good enough for visual sizing"
 * approximation. Hosts that want an exact count can wrap a real tokenizer and
 * override the displayed value.
 */

let cachedEncoder: TextEncoder | null = null;

export function byteLength(s: string): number {
  if (typeof TextEncoder === 'undefined') return s.length;
  cachedEncoder ??= new TextEncoder();
  return cachedEncoder.encode(s).length;
}

export function approxTokens(bytes: number): number {
  return Math.ceil(bytes / 4);
}

export function fmtBytes(n: number): string {
  if (n < 1000) return `${n.toString()} B`;
  return `${(n / 1000).toFixed(n < 10_000 ? 2 : 1)} KB`;
}

export function fmtTokens(n: number): string {
  if (n < 1000) return `${n.toString()} tok`;
  return `${(n / 1000).toFixed(n < 10_000 ? 2 : 1)}K tok`;
}
