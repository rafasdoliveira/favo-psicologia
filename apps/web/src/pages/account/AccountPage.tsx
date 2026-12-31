import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { formatDateBr } from '@favo/shared'
import type { MyAccount } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { useMyAccountQuery } from '@/hooks/queries/useMyAccount'
import { dateAtTime } from '@/pages/schedule/format'
import { FeaturesForm } from './FeaturesForm'
import { FiscalDataForm } from './FiscalDataForm'
import { NamesForm } from './NamesForm'
import { FISCAL_DATA_ID } from './paths'
import { PasswordForm } from './PasswordForm'

const LINK = 'text-link underline'

/** `/account` (SPEC-018): her data, her password and the terms she accepted. */
export function AccountPage() {
  const account = useMyAccountQuery()
  return (
    <div className="space-y-6 lg:space-y-8">
      <h1 className="page-title">Minha conta</h1>
      <Content account={account.data} failed={account.isError} onRetry={() => void account.refetch()} />
    </div>
  )
}

interface ContentProps {
  account?: MyAccount
  failed: boolean
  onRetry: () => void
}

function Content({ account, failed, onRetry }: Readonly<ContentProps>) {
  const [fiscalDataUnsaved, setFiscalDataUnsaved] = useState(false)
  // A failure to read it again keeps what is on the screen, with what is being typed
  if (!account) return failed ? <LoadFailure onRetry={onRetry} /> : <p className="text-sm text-muted">Carregando...</p>
  return (
    <>
      <Section
        title="Seus dados"
        about={
          <>
            Para corrigir {account.crp ? 'o CRP' : 'o CPF, o CNPJ'} ou o e-mail, abra um chamado no{' '}
            <Link to="/support" className={LINK}>
              Suporte
            </Link>
            .
          </>
        }
      >
        <NamesForm account={account} />
      </Section>
      {account.features.seesPatients && (
        <Section title="Dados fiscais" about="Usados só para gerar os recibos do Receita Saúde." id={FISCAL_DATA_ID}>
          <FiscalDataForm onUnsaved={setFiscalDataUnsaved} />
        </Section>
      )}
      {account.role === 'owner' && (
        <Section title="Como você usa o Favo" about="Define o que aparece no menu.">
          <FeaturesForm account={account} fiscalDataUnsaved={fiscalDataUnsaved} />
        </Section>
      )}
      <Section title="Senha" about="Ao trocar a senha, você continua neste navegador e sai dos outros.">
        <PasswordForm />
      </Section>
      <Section title="Termos aceitos">
        <p className="text-base text-body">
          Você aceitou os{' '}
          <Link to="/terms" target="_blank" rel="noopener noreferrer" className={LINK}>
            Termos de Uso
          </Link>{' '}
          e a{' '}
          <Link to="/privacy" target="_blank" rel="noopener noreferrer" className={LINK}>
            Política de Privacidade
          </Link>
          , versão {formatDateBr(account.termsVersion)}, em {dateAtTime(account.termsAcceptedAt)}.
        </p>
      </Section>
    </>
  )
}

/** The title and what it is about at the left, and the fields at the right (SPEC-023, AC-27). `id` is what an address like `/account#fiscal-data` leads to: the title takes the focus, and the page scrolls to it. */
function Section({ title, about, id, children }: Readonly<{ title: string; about?: ReactNode; id?: string; children: ReactNode }>) {
  const titleId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const { hash } = useLocation()
  const wanted = id !== undefined && hash === `#${id}`
  useEffect(() => {
    if (wanted) heading.current?.focus()
  }, [wanted])
  return (
    <section aria-labelledby={titleId} className="grid gap-5 border-t border-line pt-6 lg:grid-cols-[17rem_minmax(0,36rem)] lg:gap-12 lg:pt-8">
      <div className="space-y-1">
        <h2 ref={heading} id={titleId} tabIndex={wanted ? -1 : undefined} className="text-lg font-bold text-ink focus:outline-none">
          {title}
        </h2>
        {about && <p className="text-sm text-muted">{about}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}
