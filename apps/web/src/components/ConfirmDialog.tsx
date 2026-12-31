import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  buttonStyles,
} from '@/components/ui/index'

const OUTLINE = buttonStyles({ variant: 'outline' })

interface ConfirmDialogProps {
  /** Also the text of the button that opens it. */
  title: string
  /** The name of that button, when the same text is on several. */
  label?: string
  /** The title of the window, when it is not the same. */
  question?: string
  description: string
  pending: boolean
  /** In red, what cannot be undone. */
  actions: { label: string; danger?: boolean; onConfirm: () => void }[]
}

/** A button that asks before it does something. */
export function ConfirmDialog({ title, label, question = title, description, pending, actions }: Readonly<ConfirmDialogProps>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger className={OUTLINE} disabled={pending} aria-label={label}>
        {title}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="[overflow-wrap:anywhere]">{question}</AlertDialogTitle>
          <AlertDialogDescription className="[overflow-wrap:anywhere]">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          {actions.map(({ label, danger, onConfirm }, index) => (
            <AlertDialogAction key={label} className={buttonStyles({ variant: danger ? 'destructive' : index === 0 ? 'default' : 'outline' })} onClick={onConfirm}>
              {label}
            </AlertDialogAction>
          ))}
          <AlertDialogCancel className={OUTLINE}>Voltar</AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
