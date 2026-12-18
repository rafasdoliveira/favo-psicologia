import { useCallback, useState } from 'react'
import { FormAlert } from '@/components/auth/AuthLayout'
import { LogOut } from 'lucide-react'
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
  buttonStyles,
} from '@/components/ui/index'
import { useAuth } from '@/contexts/AuthContext'
import { useLeave } from '@/hooks/useUnsavedChanges'
import { cn } from '@/lib/utils'

/** Signs out, asking first about what was typed and not saved; `failed` when the API could not be reached. */
export function useSignOut() {
  const { signOut } = useAuth()
  const leave = useLeave()
  const [failed, setFailed] = useState(false)
  const confirm = () =>
    leave(() => {
      setFailed(false)
      signOut().catch(() => setFailed(true))
    })
  const clear = useCallback(() => setFailed(false), [])
  return { failed, confirm, clear }
}

const FAILED = 'Não foi possível sair. Verifique sua conexão e tente de novo.'

/** `compact` in the sidebar, where there is no room for the alert of the forms. */
export function SignOutFailure({ compact = false }: Readonly<{ compact?: boolean }>) {
  if (!compact) return <FormAlert>{FAILED}</FormAlert>
  return (
    <p role="alert" className="text-xs text-danger">
      {FAILED}
    </p>
  )
}

/** "Sair", with its question; the same in the sidebar and in the header of a phone. */
export function SignOutButton({ onConfirm, className }: Readonly<{ onConfirm: () => void; className?: string }>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button title="Sair" aria-label="Sair" className={cn('shrink-0 rounded-md text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', className)}>
          <LogOut className="h-4 w-4" />
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sair da conta</AlertDialogTitle>
          <AlertDialogDescription>
            Tem certeza que deseja sair? Você precisará fazer login novamente para acessar o sistema.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <button className={buttonStyles({ variant: 'outline' })}>Cancelar</button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <button onClick={onConfirm} className={buttonStyles({ variant: 'destructive' })}>
              Sair
            </button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
