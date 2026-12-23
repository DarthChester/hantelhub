import { useState, type FormEvent } from 'react'
import { useAuth } from '../hooks/useAuth'
import { DumbbellIcon } from '../components/Icons'

export default function Login() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    if (!email.trim() || !password) {
      setError('Bitte E-Mail und Passwort eingeben.')
      return
    }
    setBusy(true)
    if (mode === 'login') {
      const err = await signIn(email, password)
      if (err) setError(err)
    } else {
      const { error: err, needsConfirmation } = await signUp(email, password, displayName)
      if (err) setError(err)
      else if (needsConfirmation) {
        setInfo('Konto angelegt. Bitte bestätige deine E-Mail-Adresse über den Link in der Mail und melde dich dann an.')
        setMode('login')
      }
    }
    setBusy(false)
  }

  const inputClass =
    'w-full rounded-xl border border-sand-300 bg-white px-4 py-3 text-base outline-none focus:border-bordeaux-500 focus:ring-2 focus:ring-bordeaux-200'

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-bordeaux-800 to-bordeaux-600 px-4">
      <div className="mb-6 flex flex-col items-center text-white">
        <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15">
          <DumbbellIcon className="h-10 w-10" />
        </div>
        <h1 className="text-3xl font-bold">HomeGym</h1>
        <p className="text-bordeaux-100">Dein Training. Dein Fortschritt.</p>
      </div>

      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-xl" noValidate>
        <h2 className="text-xl font-semibold text-bordeaux-800">{mode === 'login' ? 'Anmelden' : 'Konto erstellen'}</h2>

        {mode === 'register' && (
          <label className="block">
            <span className="mb-1 block text-sm text-sand-700">Name (optional)</span>
            <input className={inputClass} value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" />
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-sm text-sand-700">E-Mail</span>
          <input
            className={inputClass}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm text-sand-700">Passwort</span>
          <input
            className={inputClass}
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
        {info && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800" role="status">{info}</p>}

        <button
          type="submit"
          disabled={busy}
          className="min-h-12 w-full rounded-xl bg-bordeaux-700 px-4 py-3 text-base font-semibold text-white hover:bg-bordeaux-800 disabled:opacity-60"
        >
          {busy ? 'Bitte warten …' : mode === 'login' ? 'Anmelden' : 'Registrieren'}
        </button>

        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login')
            setError(null)
            setInfo(null)
          }}
          className="w-full py-2 text-sm text-bordeaux-700 underline"
        >
          {mode === 'login' ? 'Noch kein Konto? Registrieren' : 'Schon ein Konto? Anmelden'}
        </button>
      </form>
    </div>
  )
}
