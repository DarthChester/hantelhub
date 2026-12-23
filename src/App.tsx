import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { configError } from './lib/supabase'
import Layout from './components/Layout'
import Placeholder from './components/Placeholder'
import Login from './pages/Login'
import Start from './pages/Start'
import Einstellungen from './pages/Einstellungen'

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bordeaux-700 text-lg font-semibold text-white">
      HomeGym wird geladen …
    </div>
  )
}

function ConfigError({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow">
        <h1 className="mb-2 text-xl font-bold text-red-700">Konfigurationsfehler</h1>
        <p className="text-sand-700">{message}</p>
      </div>
    </div>
  )
}

function AppRoutes() {
  const { session, loading } = useAuth()
  if (loading) return <Splash />
  if (!session) return <Login />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Start />} />
        <Route
          path="training"
          element={<Placeholder title="Training" phase={4} items={['Geführter Trainingsmodus', 'Sätze mit Gewicht, Wdh. und RPE', 'Pausentimer mit Vibration', 'Offline-Zwischenspeicher']} />}
        />
        <Route
          path="plaene"
          element={<Placeholder title="Pläne" phase={3} items={['Plan-Generator (Ganzkörper A/B, Rückenfokus)', 'Gewichtswechsel minimieren', 'Hantel-Setup pro Einheit', 'Plan-Editor']} />}
        />
        <Route
          path="uebungen"
          element={<Placeholder title="Übungen" phase={2} items={['Startbibliothek mit ca. 30 Übungen', 'Deckenhöhen-Filter', 'YouTube-Suchlinks', 'Eigene Übungen anlegen']} />}
        />
        <Route
          path="statistik"
          element={<Placeholder title="Statistik" phase={5} items={['Maximalgewicht je Übung', 'Volumen je Einheit/Muskelgruppe', 'Körpergewicht', 'Kalender & .ics-Erinnerungen']} />}
        />
        <Route path="einstellungen" element={<Einstellungen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  if (configError) return <ConfigError message={configError} />
  return (
    <AuthProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AuthProvider>
  )
}
