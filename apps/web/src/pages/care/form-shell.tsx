import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AUTH_MESSAGES } from '@favo/shared'
import type { ValidationResult } from '@favo/shared'
import type { UseMutationResult } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/AuthLayout'
import type { LeaveTexts } from '@/hooks/useUnsavedChanges'
import { DrawerBody, DrawerCancel, DrawerFooter, firstOf, useDrawerState } from '@/components/ui/drawer'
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
import { type Fields, readFailure } from '@/pages/schedule/form-parts'

interface SaveFormOptions<Form, Data, Saved> {
  initial: () => Form
  check: (form: Form) => ValidationResult<Data>
  mutation: UseMutationResult<Saved, Error, Data>
  onSaved: (saved: Saved) => void
  /** A refusal with a place of its own in the form, and not beside the buttons: true when it is one. */
  refused?: (error: unknown) => boolean
  /** What cannot be changed later: the `question` of the shell comes before it is sent. */
  asks?: boolean
  /** Something else of the same drawer is on its way. */
  busy?: boolean
  /** Something else of the same drawer would be lost. */
  unsaved?: boolean
  /** The question when leaving, when it has words of its own; a constant. */
  leave?: LeaveTexts
}

/** What a form of the record in a drawer has in common: what was typed, the refusals and the question when leaving. */
export function useSaveForm<Form extends object, Data, Saved>({ initial, check, mutation, onSaved, refused, asks = false, busy = false, unsaved = false, leave }: SaveFormOptions<Form, Data, Saved>) {
  const pending = mutation.isPending || busy
  const [first] = useState(initial)
  const [form, setForm] = useState(first)
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const [refusals, setRefusals] = useState(0)
  useDrawerState({ unsaved: unsaved || JSON.stringify(form) !== JSON.stringify(first), busy: pending, texts: leave })

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
    setRefusals((count) => count + 1)
  }
  const send = async (data: Data) => {
    setFields({})
    setFormError('')
    let saved: Saved
    try {
      saved = await mutation.mutateAsync(data)
    } catch (error) {
      if (refused?.(error)) return refuse({}, '')
      const failure = readFailure(error)
      if ('message' in failure) refuse(failure.fields, failure.message)
      return
    }
    // Not a callback of `mutate`, which is lost if what was saved takes this form off the screen
    onSaved(saved)
  }
  // What waits for her answer, in a form that asks before it saves
  const [asked, setAsked] = useState<{ data: Data } | null>(null)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const result = check(form)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    if (asks) return setAsked({ data: result.data })
    void send(result.data)
  }
  return {
    form,
    change: (changes: Partial<Form>) => setForm((current) => ({ ...current, ...changes })),
    fields,
    /** For a form that asks something of its own before it is sent. */
    send,
    shell: {
      formError,
      refusals,
      onSubmit: submit,
      pending,
      asking: asked !== null,
      onAnswer: (yes: boolean) => {
        setAsked(null)
        if (yes && asked) void send(asked.data)
      },
    },
  }
}

interface FormShellProps {
  submitLabel: string
  /** While it is on its way. */
  pendingLabel?: string
  pending: boolean
  formError: string
  /** How many times it was refused: each one takes the focus to the first field to correct. */
  refusals: number
  onSubmit: (event: FormEvent) => void
  asking?: boolean
  onAnswer?: (yes: boolean) => void
  /** Asked before saving, in a form with `asks`. */
  question?: { title: string; description: string }
  children: ReactNode
}

/** The form inside a `Drawer`; the rest of its props are the `shell` of `useSaveForm`. */
export function FormShell({ submitLabel, pendingLabel = 'Salvando...', pending, formError, refusals, onSubmit, asking = false, onAnswer, question, children }: Readonly<FormShellProps>) {
  const submitButton = useRef<HTMLButtonElement>(null)
  const element = useRef<HTMLFormElement>(null)
  // What it is filled in with may arrive after the drawer opened, with the focus still on the drawer itself
  useEffect(() => {
    if (element.current?.closest('[role="dialog"]') === document.activeElement) firstOf(element.current, 'input, textarea, button')?.focus()
  }, [])
  useEffect(() => {
    if (refusals > 0) element.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [refusals])
  // Without a field to correct: the button that saves lost the focus while it was off
  const answered = useRef(0)
  useEffect(() => {
    if (pending || answered.current === refusals) return
    answered.current = refusals
    if (document.activeElement === null || !element.current?.contains(document.activeElement)) submitButton.current?.focus()
  }, [pending, refusals])
  return (
    <form ref={element} onSubmit={onSubmit} noValidate aria-label={submitLabel} className="flex min-h-0 flex-1 flex-col">
      <DrawerBody>{children}</DrawerBody>
      {/* The key makes each refusal a new text to read, even with the same words */}
      <DrawerFooter alert={formError && <FormAlert key={refusals}>{formError}</FormAlert>}>
        <Button ref={submitButton} type="submit" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        <DrawerCancel disabled={pending} />
      </DrawerFooter>
      <AlertDialog open={asking} onOpenChange={(open) => !open && onAnswer?.(false)}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            submitButton.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{question?.title}</AlertDialogTitle>
            <AlertDialogDescription>{question?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction className={buttonStyles()} onClick={() => onAnswer?.(true)}>
              {submitLabel}
            </AlertDialogAction>
            <AlertDialogCancel className={buttonStyles({ variant: 'outline' })}>Voltar</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}

/** The labels of a list of values, as the options of a `Select`. */
export function optionsOf<Value extends string>(values: readonly Value[], labels: Record<Value, string>) {
  return values.map((value) => ({ value, label: labels[value] }))
}
