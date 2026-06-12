/**
 * Minimal `cn` helper — merges Tailwind class names.
 *
 * Requires `clsx` and `tailwind-merge` in the host project's dependencies.
 * Both are installed by the pantry scaffold (`pnpm add clsx tailwind-merge`).
 */

import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
