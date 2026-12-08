import fullInk from '@/assets/brand/logo-full-ink.png'
import fullWhite from '@/assets/brand/logo-full-white.png'
import markInk from '@/assets/brand/logo-mark-ink.png'
import markWhite from '@/assets/brand/logo-mark-white.png'
import { cn } from '@/lib/cn'

/**
 * Logótipo Michelly Hair.
 * - variant "full": monograma + nome (login, menu lateral)
 * - variant "mark": só o monograma MH (cabeçalho do telemóvel)
 */
export function Logo({
  variant = 'full',
  tone = 'ink',
  className,
}: {
  variant?: 'full' | 'mark'
  tone?: 'ink' | 'white'
  className?: string
}) {
  const src = variant === 'full' ? (tone === 'ink' ? fullInk : fullWhite) : tone === 'ink' ? markInk : markWhite
  return (
    <img
      src={src}
      alt="Michelly Hair"
      draggable={false}
      className={cn('block select-none', variant === 'full' ? 'h-auto w-40' : 'h-8 w-auto', className)}
    />
  )
}
