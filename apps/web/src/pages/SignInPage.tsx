import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AUTH_MESSAGES, SESSION_MESSAGES, signInSchema, validate } from '@favo/shared'
import { AuthLayout, FormAlert, Notice } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { useAuth } from '@/contexts/AuthContext'
import { ApiRequestError } from '@/lib/api'
import { safeNext } from '@/lib/safe-next'

interface FormError {
  message: string
  resendLink?: boolean
}

export function SignInPage() {
  const { user, notice, signIn } = useAuth()
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  // A screen that sends the person here may leave a message, e.g. the password just changed (SPEC-003, AC-3).
  // Kept once and taken out of the history, which the browser would show again on a reload
  const [arrivedWith] = useState((location.state as { notice?: string } | null)?.notice)
  useEffect(() => {
    if (location.state) navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<FormError | null>(null)
  const [pending, setPending] = useState(false)

  if (user) return <Navigate to={safeNext(params.get('next'))} replace />

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const result = validate(signInSchema, { email, password })
    if (!result.success) {
      setError({ message: SESSION_MESSAGES.missingCredentials })
      return
    }
    setPending(true)
    try {
      await signIn(result.data)
    } catch (caught) {
      setPassword('')
      if (!(caught instanceof ApiRequestError)) return setError({ message: AUTH_MESSAGES.unexpected })
      setError({ message: caught.message, resendLink: caught.body.reason === 'email-not-confirmed' })
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout title="Entrar">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {(arrivedWith ?? notice) && !error && <Notice>{arrivedWith ?? notice}</Notice>}
        <TextField
          label="E-mail"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
        />
        <TextField
          label="Senha"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
        />
        <p className="text-right text-sm">
          <Link to="/forgot-password" className="text-verde hover:underline">
            Esqueci minha senha
          </Link>
        </p>
        {error && (
          <FormAlert>
            {error.message}
            {error.resendLink && (
              <>
                {' '}
                <Link to="/resend-confirmation" className="font-medium underline">
                  Enviar novo link
                </Link>
              </>
            )}
          </FormAlert>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Entrando...' : 'Entrar'}
        </Button>
        <p className="text-center text-sm text-slate-500">
          Ainda não tem conta?{' '}
          <Link to="/sign-up" className="text-verde hover:underline">
            Criar conta
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
