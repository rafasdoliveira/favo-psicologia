import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { formatDateBr } from '@favo/shared'
import type { MyAccount } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { useMyAccountQuery } from '@/hooks/queries/useMyAccount'
import { dateAtTime } from '@/pages/schedule/format'
import { FiscalDataForm } from './FiscalDataForm'
import { NamesForm } from './NamesForm'
import { FISCAL_DATA_ID } from './paths'
import { PasswordForm } from './PasswordForm'

const LINK = 'text-link underline'

/** `/account` (SPEC-018): her data, her password and the terms she accepted. */
export function AccountPage() {
  const account = useMyAccountQuery()
  return (
    <div className="space-y-6">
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
  // A failure to read it again keeps what is on the screen, with what is being typed
  if (!account) return failed ? <LoadFailure onRetry={onRetry} /> : <p className="text-sm text-muted">Carregando...</p>
  return (
    <>
      <Section title="Seus dados">
        <NamesForm account={account} />
      </Section>
      <Section title="Dados fiscais" id={FISCAL_DATA_ID}>
        <FiscalDataForm />
      </Section>
      <Section title="Senha">
        <PasswordForm />
      </Section>
      <Section title="Termos aceitos">
        <p className="text-sm text-body">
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

/** `id` is what an address like `/account#fiscal-data` leads to: the title takes the focus, and the page scrolls to it. */
function Section({ title, id, children }: Readonly<{ title: string; id?: string; children: ReactNode }>) {
  const titleId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const { hash } = useLocation()
  const wanted = id !== undefined && hash === `#${id}`
  useEffect(() => {
    if (wanted) heading.current?.focus()
  }, [wanted])
  return (
    <section aria-labelledby={titleId} className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <h2 ref={heading} id={titleId} tabIndex={wanted ? -1 : undefined} className="text-sm font-semibold text-ink focus:outline-none">
        {title}
      </h2>
      {children}
    </section>
  )
}
