import { CircleCheck } from 'lucide-react'
import { Toaster as Sonner, toast } from 'sonner'

// Above the menu at the bottom of the phone: --toast-bottom changes with it, in index.css
const OFFSET = { bottom: 'var(--toast-bottom)', right: '1.5rem', left: '1rem' }

/** Where the toasts appear, once for the whole app (shadcn/ui Sonner, with the tokens of the app). */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      offset={OFFSET}
      mobileOffset={OFFSET}
      containerAriaLabel="Avisos"
      icons={{ success: <CircleCheck className="h-5 w-5 text-primary" aria-hidden="true" /> }}
      className="print:hidden"
      style={
        {
          fontFamily: 'inherit',
          '--normal-bg': 'rgb(var(--surface))',
          '--normal-border': 'rgb(var(--line))',
          '--normal-text': 'rgb(var(--ink))',
          '--border-radius': '0.75rem',
        } as React.CSSProperties
      }
      toastOptions={{ classNames: { toast: '!text-sm !shadow-lg', title: 'font-medium' } }}
    />
  )
}

/** The confirmation of what was done, which goes away by itself: an error stays next to the form instead. */
export function notifySuccess(message: string) {
  // "Correção salva. A versão anterior continua no histórico." says that nothing was lost: it needs more time to be read
  const long = message.split(' ').length > 6
  toast.success(message, { duration: long ? 8000 : 5000 })
}

/** Takes away the toasts on the screen, when what they talk about is no longer shown. */
export function dismissNotices() {
  toast.dismiss()
}
