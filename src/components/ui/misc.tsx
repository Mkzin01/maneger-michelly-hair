import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { initials } from '@/lib/format'

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn('animate-spin', className ?? 'size-5')} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

export function PageLoader({ label = 'A carregar…' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-ink-faint" role="status">
      <Spinner className="size-6" />
      <span className="text-sm">{label}</span>
    </div>
  )
}

export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('min-w-0 rounded-3xl border border-line/70 bg-white shadow-soft', className)} {...rest}>
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, action, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-5 pb-3', className)}>
      <div className="min-w-0">
        <h3 className="font-sans text-[17px] font-semibold lg:text-[15px]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-ink-faint">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'muted'

const toneClass: Record<Tone, string> = {
  neutral: 'bg-sand text-ink-soft',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  accent: 'bg-rose-50 text-rose-700',
  muted: 'bg-sand/70 text-ink-faint',
}

export function Badge({ tone = 'neutral', children, className, dot }: { tone?: Tone | string; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        toneClass[(tone as Tone) in toneClass ? (tone as Tone) : 'neutral'],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

const avatarPalette = ['bg-rose-100 text-rose-700', 'bg-gold-soft text-[#8a6b45]', 'bg-success-soft text-success', 'bg-info-soft text-info', 'bg-sand-deep text-ink-soft']

export function Avatar({ name, src, size = 'md', className }: { name: string; src?: string | null; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const sz = { sm: 'size-8 text-xs', md: 'size-11 text-sm', lg: 'size-14 text-base', xl: 'size-20 text-xl' }[size]
  const hash = [...name].reduce((a, c) => a + c.charCodeAt(0), 0)
  if (src) return <img src={src} alt="" className={cn('shrink-0 rounded-full object-cover', sz, className)} />
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', sz, avatarPalette[hash % avatarPalette.length], className)} aria-hidden>
      {initials(name)}
    </span>
  )
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {icon && <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-sand text-ink-faint">{icon}</div>}
      <p className="font-display text-xl font-bold">{title}</p>
      {description && <p className="mt-1.5 max-w-sm text-sm text-ink-soft">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-fade-in">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[13px] font-semibold tracking-[0.06em] text-rose-600 uppercase">{eyebrow}</p>}
        <h1 className="text-[2.125rem] leading-[1.1] font-bold sm:text-[2.4rem]">{title}</h1>
        {subtitle && <p className="mt-2 text-[15px] leading-snug text-ink-soft">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Stat({
  label,
  value,
  hint,
  icon,
  tone,
  onClick,
  className,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: 'default' | 'accent'
  onClick?: () => void
  className?: string
}) {
  const Comp = onClick ? 'button' : 'div'
  return (
    <Comp
      onClick={onClick}
      className={cn(
        'flex flex-col rounded-3xl border p-4 text-left transition-all sm:p-5',
        tone === 'accent' ? 'border-transparent bg-ink text-ivory' : 'border-line/70 bg-white shadow-soft',
        onClick && 'hover:-translate-y-0.5 hover:shadow-lift active:scale-[0.98]',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn('text-[13px] font-medium', tone === 'accent' ? 'text-ivory/70' : 'text-ink-soft')}>{label}</span>
        {icon && <span className={tone === 'accent' ? 'text-gold' : 'text-ink-faint'}>{icon}</span>}
      </div>
      <span className="tabular mt-2 font-display text-[1.5rem] leading-tight font-bold tracking-[-0.03em] whitespace-nowrap sm:text-[1.65rem]">{value}</span>
      {hint && <span className={cn('mt-1 text-xs', tone === 'accent' ? 'text-ivory/60' : 'text-ink-faint')}>{hint}</span>}
    </Comp>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; count?: number }[]
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={cn('scrollbar-none flex max-w-full gap-1 overflow-x-auto rounded-full bg-sand p-1', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex shrink-0 items-center gap-1.5 rounded-full font-medium transition-all',
            size === 'sm' ? 'min-h-9 px-3.5 py-1.5 text-[14px] lg:min-h-0 lg:text-[13px]' : 'min-h-10 px-4 py-2 text-[15px] lg:min-h-0 lg:text-sm',
            value === o.value ? 'bg-white text-ink shadow-soft' : 'text-ink-soft hover:text-ink',
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span className={cn('tabular rounded-full px-1.5 text-[11px]', value === o.value ? 'bg-rose-50 text-rose-700' : 'bg-white/60')}>{o.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn('border-line/70', className)} />
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-ink-faint">{label}</dt>
      <dd className="mt-0.5 text-[16px] break-words text-ink lg:text-[15px]">{children}</dd>
    </div>
  )
}
