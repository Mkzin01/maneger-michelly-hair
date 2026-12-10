import { twMerge } from 'tailwind-merge'

/** Junta classes e resolve conflitos do Tailwind (a última classe ganha: ex. `bg-white` + `bg-ink` → `bg-ink`). */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return twMerge(classes.filter(Boolean).join(' '))
}
