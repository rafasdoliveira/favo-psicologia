import { useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { AUTH_MESSAGES, SESSION_MESSAGES, signInSchema, validate } from '@favo/shared'
import { AuthLayout, FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { dismissNotices } from '@/components/ui/sonner'
import { useAuth } from '@/contexts/AuthContext'
import { ApiRequestError } from '@/lib/api'
import { safeNext } from '@/lib/safe-next'

interface FormError {
  message: string
  resendLink?: boolean
}

export function SignInPage() {
  const { user, signIn } = useAuth()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<FormError | null>(null)
  const [pending, setPending] = useState(false)

  if (user) return <Navigate to={safeNext(params.get('next'))} replace />

  const invited = safeNext(params.get('next')).startsWith('/rental-invite')

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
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
          <Link to="/forgot-password" className="text-link hover:underline">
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
        <p className="text-center text-sm text-muted">
          Ainda não tem conta?{' '}
          <Link to="/sign-up" className="text-link underline">
            Criar conta
          </Link>
          {invited && '. Depois, abra de novo o link do convite.'}
        </p>
      </form>
    </AuthLayout>
  )
}
