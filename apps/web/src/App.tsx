import { Routes, Route, Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { LoginPage } from '@/pages/LoginPage'
import { Dashboard } from '@/pages/Dashboard'
import { SignUpPage } from '@/pages/SignUpPage'
import { ConfirmEmailPage } from '@/pages/ConfirmEmailPage'
import { ResendConfirmationPage } from '@/pages/ResendConfirmationPage'
import { PrivacyPage, TermsPage } from '@/pages/LegalPages'
import '@/index.css'

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-verde-claro">
          <Loader2 className="h-6 w-6 text-verde" />
        </div>
        <p className="text-sm text-slate-400">Carregando...</p>
      </div>
    </div>
  )
}

export default function App() {
  const { usuario, isLoading } = useAuth()

  if (isLoading) return <LoadingScreen />

  return (
    <Routes>
      <Route path="/sign-up" element={<SignUpPage />} />
      <Route path="/confirm-email" element={<ConfirmEmailPage />} />
      <Route path="/resend-confirmation" element={<ResendConfirmationPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      {/* TODO: SPEC-002 replaces the prototype's sign-in at / with its own /sign-in */}
      <Route path="/sign-in" element={usuario ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route
        path="/"
        element={usuario ? <Navigate to="/dashboard" replace /> : <LoginPage />}
      />
      <Route
        path="/dashboard"
        element={usuario ? <Dashboard /> : <Navigate to="/" replace />}
      />
      <Route
        path="*"
        element={<Navigate to={usuario ? '/dashboard' : '/'} replace />}
      />
    </Routes>
  )
}
