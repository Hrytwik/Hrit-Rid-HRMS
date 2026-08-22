import { twMerge } from 'tailwind-merge'

// Merges class strings the way a component author actually means it: the
// last conflicting utility wins (e.g. a caller passing bg-primary reliably
// overrides a component's default bg-surface). Plain string concatenation
// doesn't guarantee that — Tailwind resolves same-specificity utilities by
// generation order in the stylesheet, not by position in the class string.
export function cn(...classes) {
  return twMerge(classes.filter(Boolean).join(' '))
}
