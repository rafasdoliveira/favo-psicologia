import { TERMS_VERSION } from '@favo/shared'
import { AuthLayout } from '@/components/auth/AuthLayout'

// Provisional texts: the owner provides the final ones before production (SPEC-001, out of scope)
function ProvisionalText({ document }: Readonly<{ document: string }>) {
  return (
    <div className="space-y-3 text-sm text-slate-700">
      <p>
        Versão {TERMS_VERSION.split('-').reverse().join('/')}. Este é um texto provisório: a versão final {document} será
        publicada antes do lançamento do Favo.
      </p>
      <p>
        O Favo guarda os dados da sua conta e dos seus pacientes para que você organize seus atendimentos. Dados de saúde
        são sensíveis (LGPD, art. 11) e só você, como profissional responsável, tem acesso ao conteúdo clínico.
      </p>
    </div>
  )
}

export function TermsPage() {
  return (
    <AuthLayout title="Termos de Uso">
      <ProvisionalText document="dos Termos de Uso" />
    </AuthLayout>
  )
}

export function PrivacyPage() {
  return (
    <AuthLayout title="Política de Privacidade">
      <ProvisionalText document="da Política de Privacidade" />
    </AuthLayout>
  )
}
