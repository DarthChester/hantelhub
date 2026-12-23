import { Component, type ErrorInfo, type ReactNode } from 'react'

type State = { error: Error | null }

/** Fängt unerwartete Fehler ab, statt eine weiße Seite zu zeigen. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('HomeGym-Fehler:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm" role="alert">
        <h1 className="mb-2 text-lg font-bold text-red-700">Da ist etwas schiefgelaufen</h1>
        <p className="mb-3 text-sm text-sand-700">
          Deine Daten sind sicher – ein laufendes Training ist auf dem Handy gespeichert. Lade die Seite neu, um weiterzumachen.
        </p>
        <p className="mb-4 rounded-lg bg-red-50 p-2 font-mono text-xs text-red-800">{this.state.error.message}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 rounded-xl bg-bordeaux-700 px-4 font-semibold text-white"
            onClick={() => window.location.reload()}
          >
            Neu laden
          </button>
          <button
            type="button"
            className="min-h-11 rounded-xl border-2 border-bordeaux-700 px-4 font-semibold text-bordeaux-700"
            onClick={() => {
              this.setState({ error: null })
              window.location.hash = '#/'
            }}
          >
            Zur Startseite
          </button>
        </div>
      </div>
    )
  }
}
