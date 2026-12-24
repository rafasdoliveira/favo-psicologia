import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AUTH_MESSAGES, signUpSchema, validate } from '@favo/shared'
import { AuthLayout, FormAlert, Notice } from '@/components/auth/AuthLayout'
import { NewPasswordField } from '@/components/auth/NewPasswordField'
import { TextField } from '@/components/auth/TextField'
import { Button, Checkbox } from '@/components/ui/index'
import { useSignUp } from '@/hooks/mutations/useSignUp'
import { ApiRequestError } from '@/lib/api'
import { cn } from '@/lib/utils'

const EMPTY = { name: '', crp: '', email: '', password: '' }

export function SignUpPage() {
  const signUp = useSignUp()
  const termsId = useId()
  const [values, setValues] = useState(EMPTY)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [sent, setSent] = useState('')

  const change = (field: keyof typeof EMPTY) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const showInvalid = (fields: Record<string, string>) => {
    setErrors(fields)
    setFormError(AUTH_MESSAGES.invalidData)
  }

  const refuse = (fields: Record<string, string>) => {
    showInvalid(fields)
    setValues((current) => ({ ...current, password: '' }))
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const input = { ...values, acceptedTerms }
    const result = validate(signUpSchema, input)
    if (!result.success) {
      refuse(result.fields)
      return
    }
    setErrors({})
    signUp.mutate(result.data, {
      onSuccess: (response) => setSent(response.message),
      onError: (error) => {
        if (!(error instanceof ApiRequestError)) return setFormError(AUTH_MESSAGES.unexpected)
        if (error.status === 400 && Object.keys(error.fields).length) return refuse(error.fields)
        if (Object.keys(error.fields).length) return showInvalid(error.fields)
        setFormError(error.message)
      },
    })
  }

  if (sent) {
    return (
      <AuthLayout title="Criar conta">
        <div className="space-y-4">
          <Notice takesFocus>{sent}</Notice>
          <p className="text-sm text-muted">
            Não recebeu?{' '}
            <Link to="/resend-confirmation" className="text-primary hover:underline">
              Enviar novo link
            </Link>
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Criar conta">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField label="Nome completo" value={values.name} onChange={change('name')} error={errors.name} autoComplete="name" />
        <TextField label="CRP" value={values.crp} onChange={change('crp')} error={errors.crp} hint="Ex.: 06/123456" />
        <TextField
          label="E-mail"
          type="email"
          value={values.email}
          onChange={change('email')}
          error={errors.email}
          autoComplete="email"
        />
        <NewPasswordField label="Senha" value={values.password} onChange={change('password')} error={errors.password} />

        <div className="space-y-1.5">
          <div className="flex items-start gap-2">
            <Checkbox
              id={termsId}
              checked={acceptedTerms}
              onCheckedChange={(checked) => setAcceptedTerms(checked === true)}
              aria-describedby={errors.acceptedTerms ? `${termsId}-error` : undefined}
              aria-invalid={errors.acceptedTerms ? true : undefined}
              className={cn('mt-0.5', errors.acceptedTerms && 'border-danger')}
            />
            <label htmlFor={termsId} className="text-sm text-body">
              Li e aceito os{' '}
              <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                Termos de Uso
              </Link>{' '}
              e a{' '}
              <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                Política de Privacidade
              </Link>
            </label>
          </div>
          {errors.acceptedTerms && (
            <p id={`${termsId}-error`} className="text-xs text-danger">
              {errors.acceptedTerms}
            </p>
          )}
        </div>

        {formError && <FormAlert>{formError}</FormAlert>}

        <Button type="submit" className="w-full" disabled={signUp.isPending}>
          {signUp.isPending ? 'Criando conta...' : 'Criar conta'}
        </Button>

        <p className="text-center text-sm text-muted">
          Já tem conta?{' '}
          <Link to="/sign-in" className="text-primary underline">
            Entrar
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
