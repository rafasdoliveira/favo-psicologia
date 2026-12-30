import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { DOCUMENT_MESSAGES, DOCUMENT_MODELS, documentPage, draftSavedText, issuedNotice, partOf, todayInSaoPaulo } from '@favo/shared'
import type { DocumentContent, DocumentPart, DocumentSigner, DocumentType, Patient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  buttonStyles,
} from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/utils'
import { PatientPageLayout } from '@/pages/patients/PatientPageLayout'
import type { Fields } from '@/pages/schedule/form-parts'
import { backToDocuments, documentPath } from './document-paths'
import { DocumentField } from './DocumentField'
import { DocumentSheet } from './DocumentSheet'
import { type Draft, useDocumentDraft } from './useDocumentDraft'

const PREVIEW = 'preview'

interface DocumentEditorProps {
  patient: Patient
  draft: Draft
  signer: DocumentSigner
  /** The demand of the care, offered as a base; empty when there is none. */
  demand: string
}

/** Writes a document until it is issued: in one form with the preview beside it, or in parts (SPEC-026, AC-2 to AC-10). */
export function DocumentEditor({ patient, draft, signer, demand }: Readonly<DocumentEditorProps>) {
  const { id, type } = draft
  const model = DOCUMENT_MODELS[type]
  const inParts = model.parts.length > 1
  const editing = useDocumentDraft(patient.id, draft)
  const { content, change, refusal, pending, savedAt } = editing
  const navigate = useNavigate()
  const { state } = useLocation()
  const [params] = useSearchParams()
  // The browser suggests it as the name of the PDF: never the name of the patient
  useDocumentTitle(model.name)

  // The part is in the address, so reloading the page goes back to it
  const asked = params.get('part')
  const previewing = inParts && asked === PREVIEW
  const index = Math.min(Math.max(Number(asked) || 1, 1), model.parts.length) - 1
  const step = previewing ? PREVIEW : String(index + 1)
  /** The first save also leaves the address of a new document for the one of the draft. */
  const go = (to: string) => navigate(`${documentPath(patient.id, id)}?part=${to}`, { replace: true, state: { moved: true } })
  const show = (to: string) => (savedAt ? go(to) : navigate(`?part=${to}`, { replace: true, state: { moved: true } }))

  const heading = useRef<HTMLHeadingElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const moved = (state as { moved?: boolean } | null)?.moved === true
  useEffect(() => {
    if (moved) (heading.current ?? title.current)?.focus()
  }, [moved, step])

  const saveAnd = async (to: string, notice?: string) => {
    dismissNotices()
    if (!(await editing.save())) return
    if (notice) notifySuccess(notice)
    go(to)
  }
  const issue = async () => {
    dismissNotices()
    if (!(await editing.issue())) return
    notifySuccess(issuedNotice(type))
    navigate(documentPath(patient.id, id), { replace: true, state: { moved: true } })
  }
  const submitting = (action: () => Promise<void>) => (event: FormEvent) => {
    event.preventDefault()
    void action()
  }

  const ending = model.feminine ? 'a' : 'o'
  const noWayBack = `Depois de emitid${ending}, o texto não muda. Para corrigir, você emite outr${ending}.`
  const page = documentPage(type, content, { signer, date: todayInSaoPaulo() })
  const alert = refusal.message && (
    <FormAlert key={refusal.attempt}>
      {refusal.message}
      {inParts && <MissingParts type={type} fields={refusal.fields} onOpen={(part) => show(String(part + 1))} />}
    </FormAlert>
  )
  const fieldsOf = (part: DocumentPart) => part.fields.map((field) => (
    <DocumentField key={field.id} field={field} value={content[field.id] ?? ''} error={refusal.fields[field.id]} onChange={(value) => change(field.id, value)} />
  ))
  const subtitle = () => {
    if (previewing) return 'Prévia. Confira antes de emitir.'
    return savedAt ? `${patient.displayName}. ${draftSavedText(savedAt)}` : model.about
  }
  const layout = (children: ReactNode) => (
    <PatientPageLayout patient={patient} title={model.name} subtitle={subtitle()} back={backToDocuments(patient)} titleRef={title}>
      {/* Printed now, it could be taken for the document itself */}
      <p className="hidden font-semibold print:block">Prévia: documento ainda não emitido.</p>
      {children}
    </PatientPageLayout>
  )

  if (!inParts) {
    return layout(
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <form onSubmit={submitting(() => saveAnd('1', DOCUMENT_MESSAGES.draftSaved))} noValidate aria-label={model.name} className="space-y-5 print:hidden">
          <fieldset disabled={pending} className="min-w-0 space-y-4">
            {fieldsOf(model.parts[0])}
          </fieldset>
          {model.aside && <Aside title={model.aside.title}>{model.aside.text}</Aside>}
          <p className="text-sm text-muted">{noWayBack}</p>
          {alert}
          <div className="flex flex-wrap gap-3">
            {/* Not what Enter does in a field: it cannot be undone */}
            <IssueButton name={model.short} pending={pending} issuing={editing.issuing} warning={noWayBack} isComplete={editing.isComplete} onIssue={() => void issue()} />
            <Button type="submit" variant="outline" disabled={pending}>
              {pending && !editing.issuing ? 'Salvando...' : 'Salvar rascunho'}
            </Button>
          </div>
        </form>
        <Preview>
          <DocumentSheet page={page} />
        </Preview>
      </div>,
    )
  }

  if (previewing) {
    return layout(
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,23.75rem)] lg:gap-12">
        <DocumentSheet page={page} />
        <section aria-labelledby="document-issue" className="space-y-3 rounded-xl bg-warning-soft p-5 print:hidden">
          <h2 id="document-issue" ref={heading} tabIndex={-1} className="text-base font-semibold text-ink focus:outline-none">
            Emitir não tem volta
          </h2>
          <p className="text-sm text-body">{noWayBack}</p>
          {alert}
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={pending} onClick={() => void issue()}>
              {editing.issuing ? 'Emitindo...' : `Emitir ${model.short}`}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => show(String(model.parts.length))}>
              Continuar escrevendo
            </Button>
          </div>
        </section>
      </div>,
    )
  }

  const part = model.parts[index]
  const isLast = index === model.parts.length - 1
  return layout(
    <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Parts type={type} current={index} disabled={pending} onOpen={(position) => show(String(position + 1))} />
      <form
        onSubmit={submitting(() => saveAnd(isLast ? PREVIEW : String(index + 2)))}
        noValidate
        aria-label={part.title}
        className="min-w-0 space-y-5"
      >
        <div>
          <h2 ref={heading} tabIndex={-1} className="text-lg font-bold text-ink focus:outline-none">
            {part.title}
          </h2>
          {part.intro && <p className="text-sm text-muted">{part.intro}</p>}
        </div>
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          {fieldsOf(part)}
          <PartNotes type={type} part={part} index={index} signer={signer} />
          {demand && type !== 'opinion' && part.fields.some((field) => field.id === 'demand') && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-canvas p-3 text-sm text-body">
              <p className="min-w-0 flex-1 basis-56">A demanda registrada no Acompanhamento pode servir de base.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => change('demand', withBase(content, demand))}>
                Usar como base
              </Button>
            </div>
          )}
        </fieldset>
        {alert}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? 'Salvando...' : isLast ? 'Salvar e ver prévia' : 'Salvar e continuar'}
          </Button>
          {index > 0 && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => show(String(index))}>
              Anterior
            </Button>
          )}
          {!isLast && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => show(PREVIEW)}>
              Ver prévia
            </Button>
          )}
        </div>
      </form>
    </div>,
  )
}

interface IssueButtonProps {
  name: string
  pending: boolean
  issuing: boolean
  warning: string
  isComplete: () => boolean
  onIssue: () => void
}

/** Asks first, in the kinds without a page of preview, which already says that there is no way back. */
function IssueButton({ name, pending, issuing, warning, isComplete, onIssue }: Readonly<IssueButtonProps>) {
  const [asking, setAsking] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <AlertDialog open={asking} onOpenChange={setAsking}>
      <Button ref={button} type="button" disabled={pending} onClick={() => setAsking(isComplete())}>
        {issuing ? 'Emitindo...' : `Emitir ${name}`}
      </Button>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          button.current?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Emitir {name}?</AlertDialogTitle>
          <AlertDialogDescription>{warning}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction className={buttonStyles()} onClick={onIssue}>
            Emitir {name}
          </AlertDialogAction>
          <AlertDialogCancel className={buttonStyles({ variant: 'outline' })}>Voltar</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** After what is already there, which is never erased (AC-6). */
function withBase({ demand: typed = '' }: DocumentContent, demand: string) {
  return typed.trim() ? `${typed.trimEnd()}\n\n${demand}` : demand
}

function Aside({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <div className="space-y-1 rounded-lg bg-canvas p-3 text-sm text-body">
      <p className="font-semibold text-ink">{title}</p>
      <p>{children}</p>
    </div>
  )
}

function Preview({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <section aria-labelledby="document-preview" className="min-w-0 space-y-2">
      <h2 id="document-preview" className="text-sm font-semibold text-ink print:hidden">
        Prévia
      </h2>
      {children}
    </section>
  )
}

function PartNotes({ type, part, index, signer }: Readonly<{ type: DocumentType; part: DocumentPart; index: number; signer: DocumentSigner }>) {
  const authorship = index === 0 && type !== 'opinion' ? [`Autoria: ${signer.name}, CRP ${signer.crp}.`] : []
  return [...authorship, ...(part.notes ?? [])].map((note) => (
    <p key={note} className="text-sm text-muted">
      {note}
    </p>
  ))
}

interface PartsProps {
  type: DocumentType
  current: number
  disabled: boolean
  onOpen: (index: number) => void
}

function Parts({ type, current, disabled, onOpen }: Readonly<PartsProps>) {
  return (
    <nav aria-label="Partes do documento">
      <ol className="space-y-1">
        {DOCUMENT_MODELS[type].parts.map(({ title }, index) => (
          <li key={title}>
            <button
              type="button"
              disabled={disabled}
              aria-current={index === current ? 'step' : undefined}
              onClick={() => onOpen(index)}
              className={cn(
                'w-full rounded-lg px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                index === current ? 'bg-primary-soft font-semibold text-ink' : 'text-body hover:bg-canvas',
              )}
            >
              {index + 1}. {title}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** What is missing, by part, with the way to it (AC-10). */
function MissingParts({ type, fields, onOpen }: Readonly<{ type: DocumentType; fields: Fields; onOpen: (part: number) => void }>) {
  const problems = Object.entries(fields)
    .map(([id, message]) => ({ part: partOf(type, id), id, message }))
    .filter(({ part }) => part >= 0)
  if (problems.length === 0) return null
  const { parts } = DOCUMENT_MODELS[type]
  return (
    <ul className="mt-2 space-y-1">
      {problems.map(({ part, id, message }) => (
        <li key={id}>
          <button type="button" className="text-left font-medium underline" onClick={() => onOpen(part)}>
            {part + 1}. {parts[part].title}
          </button>
          : {message}
        </li>
      ))}
    </ul>
  )
}
