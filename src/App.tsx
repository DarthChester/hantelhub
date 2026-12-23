import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { configError } from './lib/supabase'
import { initSync } from './lib/workoutStore'
import Layout from './components/Layout'
import Login from './pages/Login'
import Start from './pages/Start'
import Einstellungen from './pages/Einstellungen'
import Ausruestung from './pages/Ausruestung'
import Uebungen from './pages/Uebungen'
import Plaene from './pages/Plaene'
import Training from './pages/Training'
import Statistik from './pages/Statistik'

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
  useEffect(() => {
    if (session) initSync()
  }, [session])
  if (loading) return <Splash />
  if (!session) return <Login />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Start />} />
        <Route path="training" element={<Training />} />
        <Route path="plaene" element={<Plaene />} />
        <Route path="uebungen" element={<Uebungen />} />
        <Route path="statistik/:tab?" element={<Statistik />} />
        <Route path="einstellungen" element={<Einstellungen />} />
        <Route path="einstellungen/ausruestung" element={<Ausruestung />} />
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
