export function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <span className="flex size-9 items-center justify-center rounded-full bg-ink font-display text-[17px] font-semibold text-ivory">
        M<span className="text-gold">h</span>
      </span>
      <span className="leading-none">
        <span className="block font-display text-[21px] font-semibold tracking-tight text-ink">Michelly Hair</span>
        {!compact && <span className="mt-1 block text-[10.5px] font-medium tracking-[0.2em] text-ink-faint uppercase">Manager</span>}
      </span>
    </div>
  )
}
