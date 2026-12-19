import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AUTH_MESSAGES, PASSWORD_RESET_MESSAGES, resetPasswordSchema, validate } from '@favo/shared'
import { AuthLayout, buttonLink, FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { notifySuccess } from '@/components/ui/sonner'
import { useResetPassword } from '@/hooks/mutations/useResetPassword'
import { ApiRequestError } from '@/lib/api'

type Fields = Partial<Record<'password' | 'confirmation', string>>

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const reset = useResetPassword()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const [linkError, setLinkError] = useState(token ? '' : PASSWORD_RESET_MESSAGES.linkInvalid)

  const refuse = (errors: Fields) => {
    setFields(errors)
    setPassword('')
    setConfirmation('')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const result = validate(resetPasswordSchema, { token, password, confirmation })
    if (!result.success) return refuse(result.fields)
    setFields({})
    reset.mutate(result.data, {
      onSuccess: (response) => {
        notifySuccess(response.message)
        navigate('/sign-in', { replace: true })
      },
      onError: (error) => {
        if (!(error instanceof ApiRequestError)) return setFormError(AUTH_MESSAGES.unexpected)
        if (error.body.result === 'expired' || error.body.result === 'invalid') return setLinkError(error.message)
        if (Object.keys(error.fields).length) return refuse(error.fields)
        setFormError(error.message)
      },
    })
  }

  return (
    <AuthLayout title="Criar nova senha">
      {linkError ? (
        <div className="space-y-4">
          <FormAlert>{linkError}</FormAlert>
          <Link to="/forgot-password" className={buttonLink}>
            Pedir novo link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextField
            label="Nova senha"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={fields.password}
            hint={fields.password ? undefined : 'De 8 a 128 caracteres, com maiúscula, minúscula, número e caractere especial.'}
            autoComplete="new-password"
          />
          <TextField
            label="Repita a nova senha"
            type="password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            error={fields.confirmation}
            autoComplete="new-password"
          />
          {formError && <FormAlert>{formError}</FormAlert>}
          <Button type="submit" className="w-full" disabled={reset.isPending}>
            {reset.isPending ? 'Salvando...' : 'Salvar nova senha'}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
