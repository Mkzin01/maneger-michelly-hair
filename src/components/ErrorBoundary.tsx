import { Component, type ReactNode } from 'react'
import { Button } from './ui/Button'

export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
        <p className="font-display text-2xl font-semibold">Algo correu mal</p>
        <p className="max-w-sm text-sm text-ink-soft">Ocorreu um erro inesperado nesta página. Os seus dados estão seguros.</p>
        <Button onClick={() => window.location.reload()}>Recarregar</Button>
      </div>
    )
  }
}
