import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AUTH_MESSAGES, RECEIPT_MESSAGES } from '@favo/shared'
import type { ReceiptFile } from '@favo/shared'
import { FormAlert, Notice } from '@/components/auth/AuthLayout'
import { BackLink } from '@/components/BackLink'
import { LoadFailure } from '@/components/LoadFailure'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  buttonStyles,
  Card,
} from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useConfirmReceipts, useDownloadReceipts } from '@/hooks/mutations/useReceiptMutations'
import { useReceiptFileQuery } from '@/hooks/queries/useReceipts'
import { ApiRequestError } from '@/lib/api'
import { failureOf } from '@/pages/account/failure'
import { receiptsPath } from './receipt-format'

const steps = (fileName: string, refused: ReactNode): [title: string, detail: ReactNode][] => [
  ['Entre no e-CAC e abra o Carnê-Leão', 'Use a sua conta gov.br.'],
  ['Em Escrituração, clique em Importar Escrituração', `Escolha o arquivo baixado: ${fileName}.`],
  ['Clique em Analisar Arquivo', refused],
  ['Clique em Importar', 'A Receita emite os recibos e numera cada um.'],
  ['Volte aqui e confirme', 'O Favo marca os pagamentos como emitidos.'],
]

/** `/finances/receipts/:id`: what is left to do with a file, outside the Favo (SPEC-029, AC-16, AC-20 and AC-22). */
export function ReceiptFilePage() {
  const { id = '' } = useParams()
  const file = useReceiptFileQuery(id)
  if (file.data) return <ImportSteps file={file.data} />
  if (file.isPending) return <p className="text-sm text-muted">Carregando...</p>
  const notFound = file.error instanceof ApiRequestError && file.error.status === 404
  return (
    <div className="space-y-3">
      {notFound ? <FormAlert>{RECEIPT_MESSAGES.fileNotFound}</FormAlert> : <LoadFailure onRetry={() => void file.refetch()} />}
      <BackLink to="/finances?tab=receipts">Recibos</BackLink>
    </div>
  )
}

function ImportSteps({ file }: Readonly<{ file: ReceiptFile }>) {
  const navigate = useNavigate()
  const confirm = useConfirmReceipts(file.id)
  const download = useDownloadReceipts()
  const pending = confirm.isPending || download.isPending
  const failure = confirm.error ?? download.error
  const back = receiptsPath(file)

  const refused = (
    <>
      Se houver erro, a Receita mostra a linha e o campo. Corrija o CPF em{' '}
      <Link to={back} className="text-link underline">
        Recibos
      </Link>{' '}
      e gere outro arquivo.
    </>
  )

  const start = () => {
    dismissNotices()
    confirm.reset()
    download.reset()
  }
  const confirmImport = () => {
    start()
    confirm.mutate(undefined, {
      onSuccess: ({ issued }) => {
        notifySuccess(RECEIPT_MESSAGES.confirmed(issued))
        navigate(back)
      },
    })
  }

  return (
    <div className="space-y-4">
      <BackLink to={back}>Recibos</BackLink>
      <h1 className="page-title">{file.confirmed ? 'Importação confirmada' : 'Falta importar na Receita'}</h1>
      {file.confirmed ? (
        <Notice>{RECEIPT_MESSAGES.alreadyConfirmed}</Notice>
      ) : (
        <p className="text-sm text-body">O arquivo foi baixado. Os recibos só existem depois que você importar no Carnê-Leão.</p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="space-y-6 p-4">
          <ol aria-label="Como importar" className="space-y-4">
            {steps(file.fileName, refused).map(([title, detail], index) => (
              <li key={title} className="flex gap-3 text-sm">
                <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-ink">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-ink">{title}</p>
                  <p className="break-words text-muted">{detail}</p>
                </div>
              </li>
            ))}
          </ol>
          {failure && <FormAlert>{failureOf(failure).message || AUTH_MESSAGES.unexpected}</FormAlert>}
          <div className="flex flex-wrap gap-3">
            {!file.confirmed && (
              <AlertDialog>
                <AlertDialogTrigger className={buttonStyles()} disabled={pending}>
                  {confirm.isPending ? 'Salvando...' : RECEIPT_MESSAGES.imported(file.receipts)}
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Confirmar importação</AlertDialogTitle>
                    <AlertDialogDescription>{RECEIPT_MESSAGES.confirmImport(file.receipts)}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogAction className={buttonStyles()} onClick={confirmImport}>
                      Já importei
                    </AlertDialogAction>
                    <AlertDialogCancel className={buttonStyles({ variant: 'outline' })}>Voltar</AlertDialogCancel>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                start()
                download.mutate(file)
              }}
            >
              {download.isPending ? 'Baixando...' : 'Baixar de novo'}
            </Button>
          </div>
        </Card>
        <div className="space-y-4">
          <Side title="Sua responsabilidade">
            O Favo só prepara o arquivo. Conferir os dados, emitir e cancelar os recibos cabe a você, como dizem os{' '}
            <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-link underline">
              Termos de Uso
            </Link>
            .
          </Side>
          <Side title="Por que não é automático">O Favo não entra na sua conta gov.br e não guarda a sua senha.</Side>
          <Side title="Sigilo">O arquivo leva só a descrição do serviço, o valor, a data e os CPFs. Nada do prontuário.</Side>
        </div>
      </div>
    </div>
  )
}

function Side({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Card className="space-y-1 p-4 text-sm">
      <h2 className="font-semibold text-ink">{title}</h2>
      <p className="text-body">{children}</p>
    </Card>
  )
}
