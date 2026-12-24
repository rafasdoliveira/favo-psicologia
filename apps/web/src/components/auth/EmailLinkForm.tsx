import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AUTH_MESSAGES, emailOnlySchema, validate, type MessageResponse } from '@favo/shared'
import type { UseMutationResult } from '@tanstack/react-query'
import { AuthLayout, FormAlert, Notice } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { ApiRequestError } from '@/lib/api'

interface EmailLinkFormProps {
  title: string
  description: string
  submitLabel: string
  request: UseMutationResult<MessageResponse, Error, string>
}

/** The page that asks for a link by e-mail: a new password (SPEC-003) or a new confirmation (SPEC-001). */
export function EmailLinkForm({ title, description, submitLabel, request }: Readonly<EmailLinkFormProps>) {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState('')

  const refuse = (message: string) => {
    setFieldError(message)
    setFormError(AUTH_MESSAGES.invalidData)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const result = validate(emailOnlySchema, { email })
    if (!result.success) return refuse(result.fields.email)
    setFieldError(undefined)
    request.mutate(result.data.email, {
      onError: (error) => {
        if (!(error instanceof ApiRequestError)) return setFormError(AUTH_MESSAGES.unexpected)
        if (error.fields.email) return refuse(error.fields.email)
        setFormError(error.message)
      },
    })
  }

  return (
    <AuthLayout title={title}>
      {request.data ? (
        <Notice takesFocus>{request.data.message}</Notice>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <p className="text-sm text-muted">{description}</p>
          <TextField
            label="E-mail"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={fieldError}
            autoComplete="email"
          />
          {formError && <FormAlert>{formError}</FormAlert>}
          <Button type="submit" className="w-full" disabled={request.isPending}>
            {request.isPending ? 'Enviando...' : submitLabel}
          </Button>
        </form>
      )}
      <p className="mt-4 text-center text-sm text-muted">
        <Link to="/sign-in" className="text-primary hover:underline">
          Voltar para entrar
        </Link>
      </p>
    </AuthLayout>
  )
}
