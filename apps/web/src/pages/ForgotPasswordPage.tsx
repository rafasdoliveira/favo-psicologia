import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AUTH_MESSAGES, emailOnlySchema, validate } from '@favo/shared'
import { AuthLayout, FormAlert, Notice } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { useForgotPassword } from '@/hooks/mutations/useForgotPassword'
import { ApiRequestError } from '@/lib/api'

export function ForgotPasswordPage() {
  const forgot = useForgotPassword()
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState('')

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const result = validate(emailOnlySchema, { email })
    if (!result.success) {
      setFieldError(result.fields.email)
      return
    }
    setFieldError(undefined)
    forgot.mutate(result.data.email, {
      onError: (error) => {
        if (!(error instanceof ApiRequestError)) return setFormError(AUTH_MESSAGES.unexpected)
        if (error.fields.email) return setFieldError(error.fields.email)
        setFormError(error.message)
      },
    })
  }

  return (
    <AuthLayout title="Esqueci minha senha">
      {forgot.data ? (
        <Notice>{forgot.data.message}</Notice>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <p className="text-sm text-slate-600">
            Informe o e-mail da sua conta para receber um link para criar uma nova senha.
          </p>
          <TextField
            label="E-mail"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={fieldError}
            autoComplete="email"
          />
          {formError && <FormAlert>{formError}</FormAlert>}
          <Button type="submit" className="w-full" disabled={forgot.isPending}>
            {forgot.isPending ? 'Enviando...' : 'Enviar link'}
          </Button>
        </form>
      )}
      <p className="mt-4 text-center text-sm text-slate-500">
        <Link to="/sign-in" className="text-verde hover:underline">
          Voltar para entrar
        </Link>
      </p>
    </AuthLayout>
  )
}
