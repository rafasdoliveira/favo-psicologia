import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useLeaveGuard } from '@/hooks/useLeaveGuard'
import { useUnsavedChanges, type LeaveTexts } from '@/hooks/useUnsavedChanges'
import { giveFocusBack } from '@/lib/give-focus-back'
import { cn } from '@/lib/utils'
import { Button, buttonStyles, overlayStyles } from './index'
import { LeaveQuestion } from './leave-question'

export const LEAVE: LeaveTexts = { description: 'O que você digitou será perdido.', stay: 'Continuar preenchendo' }

interface DrawerState {
  /** Something typed would be lost: every way out asks first. */
  unsaved: boolean
  /** What was sent is on its way: nothing closes the drawer. */
  busy: boolean
  /** The question, when what would be lost has words of its own; a constant. */
  texts?: LeaveTexts
}

const IDLE: DrawerState = { unsaved: false, busy: false }

interface DrawerControls {
  setState: (state: DrawerState) => void
  requestClose: () => void
}

const Controls = React.createContext<DrawerControls>({ setState: () => {}, requestClose: () => {} })

/** What the form in the drawer has, for its ways out to ask or to wait. */
export function useDrawerState({ unsaved, busy, texts = LEAVE }: DrawerState) {
  const { setState } = React.useContext(Controls)
  // Closing or reloading the tab, which the drawer does not see, asks too
  useUnsavedChanges(unsaved, texts)
  React.useEffect(() => {
    setState({ unsaved, busy, texts })
    return () => setState(IDLE)
  }, [setState, unsaved, busy, texts])
}

const FIELDS = 'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])'

interface DrawerProps {
  title: string
  onClose: () => void
  /** `DrawerBody` and `DrawerFooter`, maybe inside the form. */
  children: React.ReactNode
}

/**
 * To create or change a record with several fields, over the page it belongs to (SPEC-022): at the right on the computer, the
 * whole screen on the phone. It is open while it is rendered.
 */
export function Drawer({ title, onClose, children }: Readonly<DrawerProps>) {
  const [state, setState] = React.useState(IDLE)
  const { requestClose, hold, question } = useLeaveGuard({ unsaved: state.unsaved ? (state.texts ?? LEAVE) : null, busy: state.busy, close: onClose })
  const opener = React.useRef(document.activeElement)
  const content = React.useRef<HTMLDivElement>(null)

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayStyles} />
        <DialogPrimitive.Content
          ref={content}
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col bg-surface shadow-xl focus:outline-none lg:left-auto lg:w-[33.75rem]"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            const first = firstOf(content.current, `[data-drawer-body] :is(${FIELDS})`)
            ;(first ?? content.current)?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            giveFocusBack(opener.current)
          }}
          onEscapeKeyDown={hold}
          onInteractOutside={hold}
        >
          <Controls.Provider value={{ setState, requestClose }}>
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-5 py-4 lg:px-8 lg:py-5">
              <DialogPrimitive.Title className="min-w-0 break-words text-xl font-bold tracking-[-0.02em] text-ink lg:text-2xl">{title}</DialogPrimitive.Title>
              <button
                type="button"
                aria-label="Fechar janela"
                disabled={state.busy}
                onClick={requestClose}
                className={cn(buttonStyles({ variant: 'ghost', size: 'icon' }), 'shrink-0 text-ink')}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {children}
          </Controls.Provider>
          {/* Inside the content's tree, so Radix counts the question as part of the drawer and not as leaving it */}
          <LeaveQuestion {...question} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/** On what comes before the fields and has to be read first: the drawer opens there, and not at the first field. */
export const READ_FIRST = { 'data-read-first': true, tabIndex: -1 } as const
export const firstOf = (root: ParentNode | null | undefined, fields: string) => root?.querySelector<HTMLElement>('[data-read-first]') ?? root?.querySelector<HTMLElement>(fields)

/** The only part that scrolls, so the title and the buttons stay in sight. */
export function DrawerBody({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  return <div data-drawer-body className={cn('min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 lg:px-8 lg:py-6', className)} {...props} />
}

interface DrawerFooterProps {
  /** Why it was not saved: beside the buttons, since the end of the fields may be out of sight. */
  alert?: React.ReactNode
  children: React.ReactNode
}

export function DrawerFooter({ alert, children }: Readonly<DrawerFooterProps>) {
  return (
    <div className="shrink-0 space-y-3 border-t border-line px-5 py-4 lg:px-8">
      {alert}
      <div className="flex flex-wrap gap-3">{children}</div>
    </div>
  )
}

/** "Cancelar", beside the button that saves; "Fechar" where there is nothing to save. */
export function DrawerCancel({ disabled, children = 'Cancelar' }: Readonly<{ disabled?: boolean; children?: string }>) {
  const { requestClose } = React.useContext(Controls)
  return (
    <Button type="button" variant="outline" disabled={disabled} onClick={requestClose}>
      {children}
    </Button>
  )
}
