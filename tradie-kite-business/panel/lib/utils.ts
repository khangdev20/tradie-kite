import { type ClassValue, clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Panel type sizes and colours both start with text-tm-. Keep one of each.
const merge = extendTailwindMerge({
  extend: {
    theme: { text: ['tm-hero', 'tm-h2', 'tm-h3', 'tm-figure', 'tm-lead', 'tm-body', 'tm-small', 'tm-caption'] },
  },
})

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs))
}
