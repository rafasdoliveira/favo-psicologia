import { CircleCheck, Info, TriangleAlert } from 'lucide-react'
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
      icons={{
        success: <CircleCheck className="h-5 w-5 text-primary" aria-hidden="true" />,
        info: <Info className="h-5 w-5 text-primary" aria-hidden="true" />,
        warning: <TriangleAlert className="h-5 w-5 text-warning" aria-hidden="true" />,
      }}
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

// "Correção salva. A versão anterior continua no histórico." says that nothing was lost: it needs more time to be read
function readingTime(message: string) {
  return { duration: message.split(' ').length > 6 ? 8000 : 5000 }
}

/** The confirmation of what was done, which goes away by itself: an error stays next to the form instead. */
export function notifySuccess(message: string) {
  toast.success(message, readingTime(message))
}

/** Something the person should know (a toast with the `id` of one on the screen takes its place) that is neither a result nor a problem, such as having signed out. */
export function notifyInfo(message: string, id?: string) {
  toast.info(message, { id, ...readingTime(message) })
}

/** Something that did not go as she expected, but needs no correction in a form, such as a session that expired. */
export function notifyWarning(message: string, id?: string) {
  // It often shows as she comes back to the tab, or while the page still loads: the short time would pass unseen
  toast.warning(message, { id, duration: 8000 })
}

/** Takes away the toasts on the screen, when what they talk about is no longer shown. */
export function dismissNotices() {
  toast.dismiss()
}
