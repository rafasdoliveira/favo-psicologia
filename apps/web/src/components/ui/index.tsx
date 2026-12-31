import * as React from 'react'
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog'
import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'
import { giveFocusBack } from '@/lib/give-focus-back'
import { cn } from '@/lib/utils'

// ── Button ──────────────────────────────────────────────────────────────────

type ButtonVariant = 'default' | 'destructive' | 'outline' | 'soft' | 'ghost'
type ButtonSize = 'default' | 'sm' | 'lg' | 'icon'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

/** The look of a button, for what is not a `Button`: a link or the parts of a dialog. */
export function buttonStyles({ variant = 'default', size = 'default' }: Pick<ButtonProps, 'variant' | 'size'> = {}) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',
    {
      'bg-primary text-white hover:bg-primary-strong': variant === 'default',
      'bg-danger text-white hover:bg-danger-strong': variant === 'destructive',
      'border border-field bg-surface hover:bg-canvas text-link': variant === 'outline',
      'bg-primary-soft hover:bg-scheduled text-link': variant === 'soft',
      'hover:bg-subtle text-body': variant === 'ghost',
    },
    {
      'h-[2.875rem] px-[1.125rem] text-base': size === 'default',
      'h-9 px-3 text-sm': size === 'sm',
      'h-[2.875rem] px-6 text-base': size === 'lg',
      'h-9 w-9 p-0': size === 'icon',
    },
  )
}

// The ref lets a trigger (dialog, menu, tabs) wrap it with `asChild` and give the focus back to it when closing
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, ...props }, ref) => (
  <button ref={ref} className={cn(buttonStyles({ variant, size }), className)} {...props} />
))
Button.displayName = 'Button'

// ── Input ───────────────────────────────────────────────────────────────────

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-[2.875rem] w-full rounded-lg border border-field bg-surface px-3 py-2 text-base placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-colors',
        className
      )}
      {...props}
    />
  )
)
Input.displayName = 'Input'

// ── Textarea ─────────────────────────────────────────────────────────────────

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[96px] w-full rounded-lg border border-field bg-surface px-3 py-2 text-base',
        'placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary',
        'disabled:cursor-not-allowed disabled:opacity-50 resize-none transition-colors',
        className
      )}
      {...props}
    />
  )
)
Textarea.displayName = 'Textarea'

// ── Label ───────────────────────────────────────────────────────────────────

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('block text-sm font-semibold text-ink', className)} {...props} />
}

// ── Checkbox ────────────────────────────────────────────────────────────────

export function Checkbox({ className, ...props }: React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        'h-4 w-4 shrink-0 rounded border border-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary data-[state=checked]:bg-primary data-[state=checked]:border-primary',
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center">
        <Check className="h-3 w-3 text-white" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

// ── Card ────────────────────────────────────────────────────────────────────

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-xl border border-line bg-surface', className)} {...props} />
}

// ── AlertDialog ──────────────────────────────────────────────────────────────

/** The shade behind a dialog or a question, shared with `dialog.tsx`. */
export const overlayStyles =
  'fixed inset-0 z-50 bg-brand/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0'

/** The centered surface of a dialog or a question, and how it appears and goes away. */
export const popupStyles = cn(
  'fixed left-[50%] top-[50%] z-50 translate-x-[-50%] translate-y-[-50%] rounded-xl border border-line bg-surface shadow-xl duration-200',
  'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
)

export const AlertDialog       = AlertDialogPrimitive.Root
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger

export function AlertDialogContent({ className, children, onOpenAutoFocus, onCloseAutoFocus, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Content>>) {
  // What was confirmed may disable or take away the button that asked, where Radix would lose the focus
  const opener = React.useRef<Element | null>(null)
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay className={overlayStyles} />
      <AlertDialogPrimitive.Content
        className={cn(
          popupStyles,
          'w-[calc(100%-2rem)] max-w-[30rem] p-6',
          className
        )}
        {...props}
        onOpenAutoFocus={(event) => {
          opener.current = document.activeElement
          onOpenAutoFocus?.(event)
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event)
          if (event.defaultPrevented) return
          event.preventDefault()
          giveFocusBack(opener.current)
        }}
      >
        {children}
      </AlertDialogPrimitive.Content>
    </AlertDialogPrimitive.Portal>
  )
}

export function AlertDialogHeader({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('mb-4', className)} {...props} />
}

export function AlertDialogTitle({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Title>>) {
  return <AlertDialogPrimitive.Title className={cn('text-lg font-bold text-ink', className)} {...props} />
}

export function AlertDialogDescription({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Description>>) {
  return <AlertDialogPrimitive.Description className={cn('mt-1 text-sm text-muted', className)} {...props} />
}

/** The action comes first and the way back beside it (SPEC-022, AC-27). */
export function AlertDialogFooter({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('mt-6 flex flex-wrap gap-2', className)} {...props} />
}

export const AlertDialogAction = AlertDialogPrimitive.Action
export const AlertDialogCancel = AlertDialogPrimitive.Cancel
