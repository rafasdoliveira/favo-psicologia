import { useCallback, useState, type ReactNode } from 'react'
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

export function SignOutFailure() {
  return <FormAlert>{FAILED}</FormAlert>
}

interface SignOutButtonProps {
  onConfirm: () => void
  className: string
  /** What the button shows; the icon of leaving when left out. */
  children?: ReactNode
}

/** "Sair", with its question; the same in every menu. */
export function SignOutButton({ onConfirm, className, children }: Readonly<SignOutButtonProps>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button type="button" title="Sair" aria-label="Sair" className={className}>
          {children ?? <LogOut className="h-5 w-5" aria-hidden="true" />}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sair da conta?</AlertDialogTitle>
          <AlertDialogDescription>
            Para voltar, você precisará entrar de novo com e-mail e senha.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction asChild>
            <button onClick={onConfirm} className={buttonStyles({ variant: 'destructive' })}>
              Sair
            </button>
          </AlertDialogAction>
          <AlertDialogCancel asChild>
            <button className={buttonStyles({ variant: 'outline' })}>Voltar</button>
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
