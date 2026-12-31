import { Routes, Route } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { RequireAuth } from '@/components/auth/RequireAuth'
import { useAuth } from '@/contexts/AuthContext'
import { AnswerPage } from '@/pages/AnswerPage'
import { ConfirmEmailPage } from '@/pages/ConfirmEmailPage'
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage'
import { Dashboard } from '@/pages/Dashboard'
import { PrivacyPage, TermsPage } from '@/pages/LegalPages'
import { RentalInvitePage } from '@/pages/RentalInvitePage'
import { ResendConfirmationPage } from '@/pages/ResendConfirmationPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { SignInPage } from '@/pages/SignInPage'
import { SignUpPage } from '@/pages/SignUpPage'
import { StopRemindersPage } from '@/pages/StopRemindersPage'
import '@/index.css'

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft">
          <Loader2 className="h-6 w-6 text-primary-strong" />
        </div>
        <p className="text-sm text-muted">Carregando...</p>
      </div>
    </div>
  )
}

export default function App() {
  const { isLoading } = useAuth()

  if (isLoading) return <LoadingScreen />

  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/sign-up" element={<SignUpPage />} />
      <Route path="/confirm-email" element={<ConfirmEmailPage />} />
      <Route path="/resend-confirmation" element={<ResendConfirmationPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/answer" element={<AnswerPage />} />
      <Route path="/stop-reminders" element={<StopRemindersPage />} />
      <Route
        path="/rental-invite"
        element={
          <RequireAuth>
            <RentalInvitePage />
          </RequireAuth>
        }
      />
      <Route
        path="*"
        element={
          <RequireAuth>
            <Dashboard />
          </RequireAuth>
        }
      />
    </Routes>
  )
}
