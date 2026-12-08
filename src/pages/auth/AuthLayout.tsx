import type { ReactNode } from 'react'
import { Logo } from '@/components/layout/Logo'

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="pt-safe flex min-h-dvh flex-col bg-ivory">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,#f0ddd5_0%,transparent_70%)]" />
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
        <div className="mb-10 flex justify-center"><Logo className="w-56" /></div>
        <div className="animate-slide-up">
          <h1 className="text-center text-[1.75rem] font-bold">{title}</h1>
          {subtitle && <p className="mt-2 text-center text-[15px] text-ink-soft">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
      <p className="relative pb-6 text-center text-xs text-ink-faint">Acesso privado · Michelly Hair</p>
    </div>
  )
}
