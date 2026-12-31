import { useId, useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { AUTH_MESSAGES, signUpSchema, validate } from '@favo/shared'
import type { AccountFeatures } from '@favo/shared'
import { AuthLayout, FormAlert, Notice } from '@/components/auth/AuthLayout'
import { BackLink } from '@/components/BackLink'
import { NewPasswordField } from '@/components/auth/NewPasswordField'
import { TextField } from '@/components/auth/TextField'
import { Button, Checkbox } from '@/components/ui/index'
import { useSignUp } from '@/hooks/mutations/useSignUp'
import { ApiRequestError } from '@/lib/api'
import { cn } from '@/lib/utils'

const EMPTY = { name: '', crp: '', document: '', email: '', acceptedTerms: false }
type Typed = typeof EMPTY

interface Profile {
  /** In the address, so a reload opens the same form (SPEC-032, AC-4). */
  key: string
  title: string
  about: string
  features: AccountFeatures
}

const PROFILES: Profile[] = [
  {
    key: 'patients',
    title: 'Atendo pacientes',
    about: 'Agenda, prontuário, documentos e financeiro. Também encontra salas para alugar.',
    features: { seesPatients: true, subletsRooms: false },
  },
  {
    key: 'patients-and-rooms',
    title: 'Atendo pacientes e alugo salas',
    about: 'Tudo do anterior, mais a gestão das suas salas.',
    features: { seesPatients: true, subletsRooms: true },
  },
  {
    key: 'rooms',
    title: 'Só alugo salas',
    about: 'Ocupação, locatários e recebimentos. Sem agenda clínica nem prontuário.',
    features: { seesPatients: false, subletsRooms: true },
  },
]

/** From a choice or back to it: what had the focus is gone. */
const FROM_CHOICE = { fromChoice: true }

/** `/sign-up`: how she will use Favo and then the form of that choice (SPEC-001, SPEC-032). */
export function SignUpPage() {
  const [params] = useSearchParams()
  const { state } = useLocation()
  const titleTakesFocus = typeof state === 'object' && state !== null && 'fromChoice' in state
  // Here, so going back to choose again does not lose it; the password is typed again
  const [typed, setTyped] = useState(EMPTY)
  const profile = PROFILES.find(({ key }) => key === params.get('profile'))
  if (!profile) return <Choice titleTakesFocus={titleTakesFocus} />
  return <SignUpForm key={profile.key} features={profile.features} typed={typed} onType={setTyped} titleTakesFocus={titleTakesFocus} />
}

function Choice({ titleTakesFocus }: Readonly<{ titleTakesFocus: boolean }>) {
  return (
    <AuthLayout title="Como você vai usar o Favo?" titleTakesFocus={titleTakesFocus}>
      <ul className="space-y-4 lg:space-y-5">
        {PROFILES.map(({ key, title, about }) => (
          <li key={key}>
            <Link
              to={`/sign-up?profile=${key}`}
              state={FROM_CHOICE}
              className="block rounded-xl border border-field px-5 py-4 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <span className="block text-base font-bold text-ink">{title}</span>
              <span className="mt-1 block text-base text-body">{about}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm text-muted">Você pode mudar depois, em Minha conta.</p>
      <HasAccount />
    </AuthLayout>
  )
}

function HasAccount() {
  return (
    <p className="mt-4 text-center text-sm text-muted">
      Já tem conta?{' '}
      <Link to="/sign-in" className="text-link underline">
        Entrar
      </Link>
    </p>
  )
}

interface SignUpFormProps {
  features: AccountFeatures
  typed: Typed
  onType: Dispatch<SetStateAction<Typed>>
  titleTakesFocus: boolean
}

function SignUpForm({ features, typed, onType, titleTakesFocus }: Readonly<SignUpFormProps>) {
  const signUp = useSignUp()
  const termsId = useId()
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [sent, setSent] = useState('')

  const change = (field: keyof Typed) => (event: React.ChangeEvent<HTMLInputElement>) =>
    onType((current) => ({ ...current, [field]: event.target.value }))

  const showInvalid = (fields: Record<string, string>) => {
    setErrors(fields)
    setFormError(AUTH_MESSAGES.invalidData)
  }

  const refuse = (fields: Record<string, string>) => {
    showInvalid(fields)
    setPassword('')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const { crp, document, ...person } = typed
    const input = { ...person, password, features, ...(features.seesPatients ? { crp } : { document }) }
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
            <Link to="/resend-confirmation" className="text-link hover:underline">
              Enviar novo link
            </Link>
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Criar conta"
      titleTakesFocus={titleTakesFocus}
      back={
        <BackLink to="/sign-up" state={FROM_CHOICE}>
          Como você vai usar o Favo
        </BackLink>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField label="Nome completo" value={typed.name} onChange={change('name')} error={errors.name} autoComplete="name" />
        {features.seesPatients ? (
          <TextField label="CRP" value={typed.crp} onChange={change('crp')} error={errors.crp} hint="Ex.: 06/123456" />
        ) : (
          <TextField label="CPF ou CNPJ" value={typed.document} onChange={change('document')} error={errors.document} hint="Quem só aluga salas não precisa de CRP." />
        )}
        <TextField
          label="E-mail"
          type="email"
          value={typed.email}
          onChange={change('email')}
          error={errors.email}
          autoComplete="email"
        />
        <NewPasswordField label="Senha" value={password} onChange={(event) => setPassword(event.target.value)} error={errors.password} />

        <div className="space-y-1.5">
          <div className="flex items-start gap-2">
            <Checkbox
              id={termsId}
              checked={typed.acceptedTerms}
              onCheckedChange={(checked) => onType((current) => ({ ...current, acceptedTerms: checked === true }))}
              aria-describedby={errors.acceptedTerms ? `${termsId}-error` : undefined}
              aria-invalid={errors.acceptedTerms ? true : undefined}
              className={cn('mt-0.5', errors.acceptedTerms && 'border-danger')}
            />
            <label htmlFor={termsId} className="text-sm text-body">
              Li e aceito os{' '}
              <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-link underline">
                Termos de Uso
              </Link>{' '}
              e a{' '}
              <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="text-link underline">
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

        <HasAccount />
      </form>
    </AuthLayout>
  )
}
