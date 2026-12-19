import type { ComponentPropsWithoutRef } from 'react'
import type { LeaveTexts } from '@/hooks/useUnsavedChanges'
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

interface LeaveQuestionProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  texts: LeaveTexts | null | undefined
  onLeave: () => void
  onCloseAutoFocus?: ComponentPropsWithoutRef<typeof AlertDialogContent>['onCloseAutoFocus']
}

/** "Sair sem salvar?": asked before leaving a page or a dialog with something typed, in the words of what would be lost. */
export function LeaveQuestion({ open, onOpenChange, texts, onLeave, onCloseAutoFocus }: Readonly<LeaveQuestionProps>) {
  const action = texts?.action ?? 'Sair sem salvar'
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{action}?</AlertDialogTitle>
          <AlertDialogDescription>{texts?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={buttonStyles({ variant: 'outline' })}>{texts?.stay}</AlertDialogCancel>
          <AlertDialogAction className={buttonStyles({ variant: 'destructive' })} onClick={onLeave}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
