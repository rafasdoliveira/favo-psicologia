import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AUTH_MESSAGES } from '@favo/shared'
import { AuthLayout, FormAlert, Notice, buttonLink } from '@/components/auth/AuthLayout'
import { useConfirmEmail } from '@/hooks/mutations/useConfirmEmail'
import { ApiRequestError } from '@/lib/api'


export function ConfirmEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const { mutate, data, error, isError } = useConfirmEmail()
  // The token works once: StrictMode runs effects twice in development
  const sent = useRef(false)

  useEffect(() => {
    if (!token || sent.current) return
    sent.current = true
    mutate(token)
  }, [token, mutate])

  return <AuthLayout title="Confirmação de e-mail">{content()}</AuthLayout>

  function content() {
    if (!token) return <FormAlert>{AUTH_MESSAGES.linkInvalid}</FormAlert>
    if (data) {
      return (
        <div className="space-y-4">
          <Notice>{data.message}</Notice>
          <Link to="/sign-in" className={buttonLink}>
            Entrar
          </Link>
        </div>
      )
    }
    if (isError) {
      const expired = error instanceof ApiRequestError && error.body.result === 'expired'
      return (
        <div className="space-y-4">
          <FormAlert>{error instanceof ApiRequestError ? error.message : AUTH_MESSAGES.unexpected}</FormAlert>
          {expired && (
            <Link to="/resend-confirmation" className={buttonLink}>
              Enviar novo link
            </Link>
          )}
        </div>
      )
    }
    return <p className="text-sm text-slate-500">Confirmando seu e-mail...</p>
  }
}
