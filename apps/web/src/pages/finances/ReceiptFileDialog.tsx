import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AUTH_MESSAGES,
  DEFAULT_RECEIPT_DESCRIPTION,
  formatAmount,
  formatDateBr,
  missingCpfText,
  RECEIPT_MESSAGES,
  receiptFileSchema,
  validate,
} from '@favo/shared'
import type { ReceiptFile, ReceiptFilePreview, ReceiptPeriod } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { LoadFailure } from '@/components/LoadFailure'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button, buttonStyles } from '@/components/ui/index'
import { dismissNotices } from '@/components/ui/sonner'
import { useDownloadReceipts, usePrepareReceipts } from '@/hooks/mutations/useReceiptMutations'
import { useReceiptPreviewQuery } from '@/hooks/queries/useReceipts'
import { failureOf } from '@/pages/account/failure'
import { FISCAL_DATA } from '@/pages/account/paths'
import { useFocusAfterSaving } from '@/pages/account/useFocusAfterSaving'

/** Beyond these, the list only says how many more: it would push the button out of sight. */
const LISTED = 5
const TITLE = 'Gerar arquivo para a Receita'

/** "Gerar arquivo": what goes in the file of the period, before saving it (SPEC-029, AC-15 to AC-19). */
export function ReceiptFileDialog({ period }: Readonly<{ period: ReceiptPeriod }>) {
  return (
    <Dialog>
      <DialogTrigger className={buttonStyles()}>Gerar arquivo</DialogTrigger>
      <DialogContent>
        <Preview period={period} />
      </DialogContent>
    </Dialog>
  )
}

function Preview({ period }: Readonly<{ period: ReceiptPeriod }>) {
  const preview = useReceiptPreviewQuery(period)
  const data = preview.data
  return (
    <>
      <DialogHeader>
        <DialogTitle>{TITLE}</DialogTitle>
        {data && <DialogDescription>{`${RECEIPT_MESSAGES.receipts(data.receipts)}, ${formatAmount(data.amount)}`}</DialogDescription>}
        {preview.isPending && <DialogDescription>Carregando...</DialogDescription>}
      </DialogHeader>
      {data && <FileForm period={period} preview={data} />}
      {!data && preview.isError && <LoadFailure onRetry={() => void preview.refetch()} />}
    </>
  )
}

function FileForm({ period, preview }: Readonly<{ period: ReceiptPeriod; preview: ReceiptFilePreview }>) {
  const navigate = useNavigate()
  const prepare = usePrepareReceipts()
  const download = useDownloadReceipts()
  const pending = prepare.isPending || download.isPending
  const [description, setDescription] = useState<string>(DEFAULT_RECEIPT_DESCRIPTION)
  // Prepared, but its download failed: trying again saves the same file
  const [prepared, setPrepared] = useState<ReceiptFile | null>(null)
  const [fieldError, setFieldError] = useState<string>()
  const [formError, setFormError] = useState('')
  const { form, focusAfter } = useFocusAfterSaving(pending)
  const { firstDay, lastDay, leftOut, professional } = preview

  const refuse = (error: unknown) => {
    const failure = failureOf(error)
    setFieldError(failure.fields.description)
    setFormError(failure.message)
    focusAfter('refused')
  }
  const save = (file: ReceiptFile) => {
    setPrepared(file)
    download.mutate(file, { onSuccess: () => navigate(`/finances/receipts/${file.id}`), onError: refuse })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    setFieldError(undefined)
    setFormError('')
    if (prepared) return save(prepared)
    const result = validate(receiptFileSchema, { ...period, description })
    if (!result.success) {
      setFieldError(result.fields.description)
      setFormError(AUTH_MESSAGES.invalidData)
      return focusAfter('refused')
    }
    prepare.mutate(result.data, { onSuccess: save, onError: refuse })
  }

  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="space-y-4 text-sm text-body">
      {firstDay && lastDay && (
        <p>
          Pagamentos de {formatDateBr(firstDay)} a {formatDateBr(lastDay)}.
        </p>
      )}
      {leftOut.length > 0 && (
        <div className="space-y-1 rounded-lg border border-warning/40 bg-warning-soft p-4 text-warning">
          <p className="font-medium">{RECEIPT_MESSAGES.leftOut(leftOut.length)}</p>
          <ul className="space-y-1">
            {leftOut.slice(0, LISTED).map((payment, index) => (
              // Two payments of one patient may be of the same day
              <li key={`${index}-${payment.paidOn}`}>{missingCpfText(payment)}</li>
            ))}
            {leftOut.length > LISTED && <li>E mais {leftOut.length - LISTED}.</li>}
          </ul>
        </div>
      )}
      <fieldset disabled={pending} className="min-w-0">
        <TextField
          label="Descrição no recibo"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value)
            setPrepared(null)
          }}
          error={fieldError}
          hint="Não escreva nada sobre o conteúdo das sessões."
        />
      </fieldset>
      <Fact title="Profissional">
        <p>
          {professional.name}, CRP {professional.crp}
        </p>
        <p className="text-muted">O CPF precisa ser o mesmo que entra no Carnê-Leão.</p>
      </Fact>
      <Fact title="Sua responsabilidade">
        <p>
          O Favo só prepara o arquivo. Conferir os dados, emitir e cancelar os recibos cabe a você, como dizem os{' '}
          <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-link underline">
            Termos de Uso
          </Link>
          .
        </p>
      </Fact>
      {!professional.hasCpf && (
        <p className="rounded-lg border border-warning/40 bg-warning-soft p-4 text-warning">
          {RECEIPT_MESSAGES.ownCpf}{' '}
          <Link to={FISCAL_DATA} className="font-medium underline">
            Dados fiscais
          </Link>
        </p>
      )}
      {formError && <FormAlert>{formError}</FormAlert>}
      <DialogFooter>
        <DialogClose className={buttonStyles({ variant: 'outline' })}>Cancelar</DialogClose>
        {professional.hasCpf && (
          <Button type="submit" disabled={pending}>
            {pending ? 'Baixando...' : 'Baixar arquivo'}
          </Button>
        )}
      </DialogFooter>
    </form>
  )
}

function Fact({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <div className="space-y-0.5">
      <h3 className="font-medium text-ink">{title}</h3>
      {children}
    </div>
  )
}
