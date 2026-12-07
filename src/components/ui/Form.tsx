import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

const control =
  'w-full rounded-2xl border border-line bg-white px-4 text-ink placeholder:text-ink-faint/80 transition-colors focus:border-rose-500 focus:ring-4 focus:ring-rose-100 focus:outline-none disabled:bg-sand disabled:text-ink-faint aria-[invalid=true]:border-danger'

export function Field({
  label,
  hint,
  error,
  children,
  className,
  required,
  htmlFor,
}: {
  label?: ReactNode
  hint?: ReactNode
  error?: string | null
  children: ReactNode
  className?: string
  required?: boolean
  htmlFor?: string
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-soft">
          {label}
          {required && <span className="text-rose-600"> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-[13px] text-danger" role="alert">{error}</p>
      ) : hint ? (
        <p className="text-[13px] text-ink-faint">{hint}</p>
      ) : null}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode; error?: string | null; suffix?: ReactNode; leading?: ReactNode; fieldClassName?: string }

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, className, fieldClassName, suffix, leading, id, required, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  const input = (
    <div className="relative">
      {leading && <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-faint">{leading}</span>}
      <input
        ref={ref}
        id={inputId}
        required={required}
        aria-invalid={!!error || undefined}
        className={cn(control, 'h-12', leading ? 'pl-10' : undefined, suffix ? 'pr-12' : undefined, className)}
        {...rest}
      />
      {suffix && <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm text-ink-faint">{suffix}</span>}
    </div>
  )
  if (!label && !hint && !error) return input
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={inputId} className={fieldClassName}>
      {input}
    </Field>
  )
})

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: ReactNode; hint?: ReactNode; error?: string | null; fieldClassName?: string }

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, className, fieldClassName, id, rows = 3, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  const el = <textarea ref={ref} id={inputId} rows={rows} aria-invalid={!!error || undefined} className={cn(control, 'py-3 leading-relaxed', className)} {...rest} />
  if (!label && !hint && !error) return el
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId} className={fieldClassName}>
      {el}
    </Field>
  )
})

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label?: ReactNode; hint?: ReactNode; error?: string | null; fieldClassName?: string }

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, className, fieldClassName, id, children, required, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  const el = (
    <select
      ref={ref}
      id={inputId}
      required={required}
      aria-invalid={!!error || undefined}
      className={cn(control, 'h-12 appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2020%2020%27%20fill%3D%27%239a8f86%27%3E%3Cpath%20d%3D%27M5.3%207.3a1%201%200%20011.4%200L10%2010.6l3.3-3.3a1%201%200%20111.4%201.4l-4%204a1%201%200%2001-1.4%200l-4-4a1%201%200%20010-1.4z%27/%3E%3C/svg%3E")] bg-[length:1.1rem] bg-[right_0.9rem_center] bg-no-repeat pr-10', className)}
      {...rest}
    >
      {children}
    </select>
  )
  if (!label && !hint && !error) return el
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={inputId} className={fieldClassName}>
      {el}
    </Field>
  )
})

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
}) {
  const id = useId()
  return (
    <label htmlFor={id} className={cn('flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-line bg-white p-4', disabled && 'cursor-not-allowed opacity-60')}>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] text-ink-faint">{description}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input id={id} type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-7 w-12 rounded-full bg-sand-deep transition-colors peer-checked:bg-success peer-focus-visible:ring-4 peer-focus-visible:ring-rose-100" />
        <span className="absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  )
}

export function ChipGroup<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T | null
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  label?: ReactNode
  className?: string
}) {
  return (
    <Field label={label} className={className}>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              'rounded-full border px-3.5 py-2 text-sm font-medium transition-all active:scale-95',
              value === o.value ? 'border-ink bg-ink text-ivory' : 'border-line bg-white text-ink-soft hover:border-ink-faint',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </Field>
  )
}
