import { useEffect, useState } from 'react'

export type WakeLockState = 'unsupported' | 'active' | 'inactive'

/**
 * Mantém o ecrã ligado enquanto a página está visível (Screen Wake Lock API).
 * No iPad funciona no Safari recente; quando não é suportado, a Michelly pode
 * desativar o bloqueio automático nas definições do iPad.
 */
export function useWakeLock(enabled: boolean): WakeLockState {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const [state, setState] = useState<WakeLockState>(supported ? 'inactive' : 'unsupported')

  useEffect(() => {
    if (!enabled || !supported) return
    let sentinel: WakeLockSentinel | null = null
    let disposed = false
    const request = async () => {
      if (disposed || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
      try {
        sentinel = await navigator.wakeLock.request('screen')
        setState('active')
        sentinel.addEventListener('release', () => !disposed && setState('inactive'))
      } catch {
        setState('inactive')
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', request)
      sentinel?.release().catch(() => undefined)
    }
  }, [enabled, supported])

  return state
}
