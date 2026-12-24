import { EmailLinkForm } from '@/components/auth/EmailLinkForm'
import { useForgotPassword } from '@/hooks/mutations/useForgotPassword'

export function ForgotPasswordPage() {
  return (
    <EmailLinkForm
      title="Esqueci minha senha"
      description="Informe o e-mail da sua conta para receber um link para criar uma nova senha."
      submitLabel="Enviar link"
      request={useForgotPassword()}
    />
  )
}
