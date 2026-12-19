import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { LeaveTexts } from '@/hooks/useUnsavedChanges'
import { cn } from '@/lib/utils'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  buttonStyles,
} from './index'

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
}

export function DialogContent({ className, children, unsaved, onEscapeKeyDown, onInteractOutside, ...props }: Readonly<DialogContentProps>) {
  const setOpen = React.useContext(SetOpen)
  const [asking, setAsking] = React.useState(false)
  // Where she was when the question came, to go back there if she stays
  const before = React.useRef<HTMLElement | null>(null)
  const ask = () => {
    if (asking) return
    before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setAsking(true)
  }
  const requestClose = () => (unsaved ? ask() : setOpen(false))
  const holdIfUnsaved = (event: Event) => {
    if (!unsaved || event.defaultPrevented) return
    event.preventDefault()
    ask()
  }
  const action = unsaved?.action ?? 'Sair sem salvar'

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content
        className={cn(
          'fixed left-[50%] top-[50%] z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] flex-col rounded-xl border border-line bg-surface shadow-xl duration-200',
          'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          className,
        )}
        {...props}
        onEscapeKeyDown={(event) => {
          onEscapeKeyDown?.(event)
          holdIfUnsaved(event)
        }}
        onInteractOutside={(event) => {
          onInteractOutside?.(event)
          holdIfUnsaved(event)
        }}
      >
        {/* Only the body scrolls, so the button to close stays in sight in a form taller than the screen */}
        <div className="min-h-0 overflow-y-auto p-6">
          <RequestClose.Provider value={requestClose}>{children}</RequestClose.Provider>
        </div>
        <button
          type="button"
          aria-label="Fechar janela"
          onClick={requestClose}
          className={cn(buttonStyles({ variant: 'ghost', size: 'icon' }), 'absolute right-3 top-3 text-muted hover:text-ink')}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        {/* Inside the content's tree, so Radix counts the question as part of the dialog and not as leaving it */}
        <AlertDialog open={asking} onOpenChange={setAsking}>
          <AlertDialogContent
            // The question has no trigger of its own: staying gives the focus back to where she was typing
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              before.current?.focus()
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{action}?</AlertDialogTitle>
              <AlertDialogDescription>{unsaved?.description}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className={buttonStyles({ variant: 'outline' })}>{unsaved?.stay}</AlertDialogCancel>
              <AlertDialogAction className={buttonStyles({ variant: 'destructive' })} onClick={() => setOpen(false)}>
                {action}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function DialogHeader({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('mb-4 pr-8', className)} {...props} />
}

export function DialogTitle({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>>) {
  return <DialogPrimitive.Title className={cn('text-base font-semibold text-ink', className)} {...props} />
}

export function DialogDescription({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>>) {
  return <DialogPrimitive.Description className={cn('mt-1 text-sm text-muted', className)} {...props} />
}

export function DialogFooter({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('mt-6 flex flex-wrap justify-end gap-2', className)} {...props} />
}
