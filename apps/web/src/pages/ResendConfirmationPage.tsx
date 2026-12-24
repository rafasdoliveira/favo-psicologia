import { EmailLinkForm } from '@/components/auth/EmailLinkForm'
import { useResendConfirmation } from '@/hooks/mutations/useResendConfirmation'

export function ResendConfirmationPage() {
  return (
    <EmailLinkForm
      title="Novo link de confirmação"
      description="Informe o e-mail da sua conta para receber um novo link de confirmação."
      submitLabel="Enviar novo link"
      request={useResendConfirmation()}
    />
  )
}
