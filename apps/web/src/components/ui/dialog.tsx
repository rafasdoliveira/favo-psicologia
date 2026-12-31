import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useLeaveGuard } from '@/hooks/useLeaveGuard'
import type { LeaveTexts } from '@/hooks/useUnsavedChanges'
import { giveFocusBack } from '@/lib/give-focus-back'
import { cn } from '@/lib/utils'
import { buttonStyles, overlayStyles, popupStyles } from './index'
import { LeaveQuestion } from './leave-question'

// The content asks before closing with something typed, so it needs to close the dialog by itself
const SetOpen = React.createContext<(open: boolean) => void>(() => {})

interface DialogProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
}

/** A short form or task over the page (shadcn/ui Dialog); open by its trigger or by `open`. */
export function Dialog({ open: openProp, defaultOpen = false, onOpenChange, children }: Readonly<DialogProps>) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen)
  const open = openProp ?? uncontrolled
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )
  return (
    <SetOpen.Provider value={setOpen}>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        {children}
      </DialogPrimitive.Root>
    </SetOpen.Provider>
  )
}

export const DialogTrigger = DialogPrimitive.Trigger

// Every way out of the content passes here, so none of them loses what was typed without asking
const RequestClose = React.createContext<() => void>(() => {})

/** A button of the form that closes the dialog ("Cancelar"); with something typed, it asks first. */
export function DialogClose({ onClick, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof DialogPrimitive.Close>>) {
  const requestClose = React.useContext(RequestClose)
  return (
    <DialogPrimitive.Close
      {...props}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        event.preventDefault()
        requestClose()
      }}
    />
  )
}

interface DialogContentProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** While something typed would be lost, closing asks first, in these words. */
  unsaved?: LeaveTexts | null
  /** What was sent is on its way: nothing closes the window, or its answer would be lost. */
  busy?: boolean
}

export function DialogContent({ className, children, unsaved, busy, onOpenAutoFocus, onCloseAutoFocus, onEscapeKeyDown, onInteractOutside, ...props }: Readonly<DialogContentProps>) {
  const setOpen = React.useContext(SetOpen)
  const { requestClose, hold, question } = useLeaveGuard({ unsaved, busy, close: () => setOpen(false) })
  // Radix gives the focus back only to a `DialogTrigger`, and a dialog opened by state has none
  const opener = React.useRef<Element | null>(null)

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlayStyles} />
      <DialogPrimitive.Content
        className={cn(
          popupStyles,
          'flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col',
          className,
        )}
        {...props}
        onOpenAutoFocus={(event) => {
          // Before the focus goes in
          opener.current = document.activeElement
          onOpenAutoFocus?.(event)
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event)
          if (event.defaultPrevented) return
          event.preventDefault()
          giveFocusBack(opener.current)
        }}
        onEscapeKeyDown={(event) => {
          onEscapeKeyDown?.(event)
          hold(event)
        }}
        onInteractOutside={(event) => {
          onInteractOutside?.(event)
          hold(event)
        }}
      >
        {/* Only the body scrolls, so the button to close stays in sight in a form taller than the screen */}
        <div className="min-h-0 overflow-y-auto p-6">
          <RequestClose.Provider value={requestClose}>{children}</RequestClose.Provider>
        </div>
        <button
          type="button"
          aria-label="Fechar janela"
          disabled={busy}
          onClick={requestClose}
          className={cn(buttonStyles({ variant: 'ghost', size: 'icon' }), 'absolute right-3 top-3 text-muted hover:text-ink')}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        {/* Inside the content's tree, so Radix counts the question as part of the dialog and not as leaving it */}
        <LeaveQuestion {...question} />
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function DialogHeader({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('mb-4 pr-8', className)} {...props} />
}

export function DialogTitle({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>>) {
  return <DialogPrimitive.Title className={cn('text-lg font-bold text-ink', className)} {...props} />
}

export function DialogDescription({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>>) {
  return <DialogPrimitive.Description className={cn('mt-1 text-sm text-muted', className)} {...props} />
}

export function DialogFooter({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('mt-6 flex flex-wrap gap-2', className)} {...props} />
}
