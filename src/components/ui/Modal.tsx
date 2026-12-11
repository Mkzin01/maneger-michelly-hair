import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { IconButton } from './Button'

const isMobile = () => !window.matchMedia('(min-width: 768px)').matches

/**
 * Zona do ecrã realmente visível (sem o teclado). No iOS, consoante a versão, o teclado
 * encolhe só a área visível ou também a área dos elementos fixos; alinhar a folha com a
 * área visível (posição e altura) funciona nos dois casos, sem descontar o teclado duas vezes.
 */
function useVisibleArea(active: boolean) {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setArea({ top: Math.max(0, Math.round(vv.offsetTop)), height: Math.round(vv.height) }))
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      cancelAnimationFrame(frame)
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      setArea(null)
    }
  }, [active])
  return area
}

const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]), textarea'

/**
 * Modal: folha inferior no telemóvel (desliza para baixo para fechar), janela centrada no computador.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; t: number; id: number } | null>(null)
  const [offset, setOffset] = useState(0)
  const mobile = open && isMobile()
  const area = useVisibleArea(mobile)
  // A escrever num campo (teclado aberto): cabeçalho e botões mais compactos para sobrar espaço.
  const [typing, setTyping] = useState(false)

  useEffect(() => {
    if (!open) return
    setOffset(0)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const t = setTimeout(() => {
      if (panelRef.current?.contains(document.activeElement)) return
      const el = panelRef.current?.querySelector<HTMLElement>('[data-autofocus], input:not([type=hidden]):not([disabled]), textarea, select')
      // No telemóvel não abre o teclado sozinho: a Michelly escolhe onde tocar.
      if (el && !isMobile()) el.focus()
      else panelRef.current?.focus()
    }, 50)
    // Ao tocar num campo, garante que fica visível acima do teclado.
    let blurTimer = 0
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement
      if (!isMobile()) return
      if (target.matches(TEXT_FIELD)) {
        window.clearTimeout(blurTimer)
        setTyping(true)
      }
      if (!target.matches(`${TEXT_FIELD}, select`)) return
      // Pesquisa com lista de resultados: o campo sobe ao topo para a lista caber por baixo.
      const block = target.getAttribute('role') === 'combobox' ? 'start' : 'center'
      setTimeout(() => target.scrollIntoView({ block, behavior: 'smooth' }), 350)
    }
    const onFocusOut = () => {
      blurTimer = window.setTimeout(() => {
        if (!panelRef.current?.contains(document.activeElement) || !document.activeElement?.matches(TEXT_FIELD)) setTyping(false)
      }, 120)
    }
    const panel = panelRef.current
    panel?.addEventListener('focusin', onFocusIn)
    panel?.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      panel?.removeEventListener('focusin', onFocusIn)
      panel?.removeEventListener('focusout', onFocusOut)
      window.clearTimeout(blurTimer)
      clearTimeout(t)
      setTyping(false)
    }
  }, [open, onClose])

  // Gesto de arrastar para baixo (só no telemóvel, a partir da pega/cabeçalho).
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isMobile() || (e.target as HTMLElement).closest('button, a, input, select, textarea')) return
    drag.current = { y: e.clientY, t: performance.now(), id: e.pointerId }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== e.pointerId) return
    const dy = e.clientY - drag.current.y
    setOffset(dy > 0 ? dy : dy / 6) // para cima resiste, como no iOS
  }
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== e.pointerId) return
    const dy = e.clientY - drag.current.y
    const velocity = dy / Math.max(1, performance.now() - drag.current.t)
    drag.current = null
    const height = panelRef.current?.offsetHeight ?? 600
    if (dy > Math.min(160, height * 0.3) || (dy > 40 && velocity > 0.5)) {
      setOffset(height)
      setTimeout(onClose, 180)
    } else {
      setOffset(0)
    }
  }

  if (!open) return null
  const dragging = drag.current !== null

  return createPortal(
    <div
      className="fixed inset-x-0 top-0 z-50 flex h-full items-end justify-center md:items-center md:p-6"
      style={area ? { top: area.top, height: area.height } : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : undefined}
    >
      <div
        className="absolute inset-0 animate-fade-in bg-ink/35 transition-opacity md:backdrop-blur-[2px]"
        style={offset > 0 ? { opacity: Math.max(0.2, 1 - offset / 500) } : undefined}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'relative flex w-full animate-sheet-up flex-col rounded-t-[28px] bg-ivory shadow-lift outline-none md:animate-scale-in md:rounded-3xl',
          !dragging && 'transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
          { sm: 'md:max-w-md', md: 'md:max-w-xl', lg: 'md:max-w-3xl' }[size],
        )}
        style={{
          maxHeight: area
            ? typing
              ? `${area.height - 8}px`
              : `calc(${area.height}px - max(2.5rem, env(safe-area-inset-top) + 0.75rem))`
            : 'calc(100dvh - max(2.5rem, env(safe-area-inset-top) + 0.75rem))',
          transform: offset ? `translateY(${offset}px)` : undefined,
        }}
      >
        <div className="touch-none md:touch-auto" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          <div className={cn('mx-auto mt-2 h-[5px] w-9 rounded-full bg-ink/15 md:hidden', typing && 'hidden')} aria-hidden />
          <div className={cn('flex items-start justify-between gap-4 px-5 pt-3 pb-2 md:px-7 md:pt-6', typing && 'items-center pt-2.5 pb-1')}>
            <div className="min-w-0 pt-1">
              <h2 className={cn('text-[22px] leading-tight font-bold md:text-2xl md:font-semibold', typing && 'text-[18px]')}>{title}</h2>
              {description && !typing && <p className="mt-1 text-[15px] text-ink-soft">{description}</p>}
            </div>
            <IconButton label="Fechar" onClick={onClose} variant="soft" className="-mr-1 size-9 bg-sand text-ink-soft md:size-10">
              <X className="size-[18px]" strokeWidth={2.4} />
            </IconButton>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-5 md:px-7">{children}</div>
        {footer && (
          <div
            className={cn(
              'flex flex-wrap justify-end gap-2 border-t border-line/70 px-5 pt-3 md:px-7 md:pb-5',
              // No telemóvel os botões ocupam a largura toda: mais fáceis de tocar com o polegar.
              'max-md:[&>*]:min-h-12 max-md:[&>*]:flex-1 max-md:[&>*]:basis-[40%] max-md:[&>*]:text-[17px]',
              typing ? 'pt-2 pb-2 max-md:[&>*]:min-h-11 max-md:[&>*]:text-[16px]' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]',
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
