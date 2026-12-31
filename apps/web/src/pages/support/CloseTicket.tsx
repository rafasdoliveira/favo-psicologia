import type { RefObject } from 'react'
import { SUPPORT_MESSAGES } from '@favo/shared'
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
  Button,
} from '@/components/ui/index'
import { useConfirmFocus } from '@/hooks/useConfirmFocus'

interface CloseTicketProps {
  label: string
  /** What closing means for the one reading. */
  effect: string
  /** Something was typed and not sent. */
  typed: boolean
  disabled: boolean
  closing: boolean
  buttonRef: RefObject<HTMLButtonElement>
  onConfirm: () => void
}

/** The button that closes a ticket and its question: no side can open it again (SPEC-024, AC-14, AC-24). */
export function CloseTicket({ label, effect, typed, disabled, closing, buttonRef, onConfirm }: Readonly<CloseTicketProps>) {
  const focus = useConfirmFocus()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild onClick={focus.onOpen}>
        <Button ref={buttonRef} variant="outline" disabled={disabled}>
          {closing ? 'Fechando...' : label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent onCloseAutoFocus={focus.onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{SUPPORT_MESSAGES.confirmClose}</AlertDialogTitle>
          <AlertDialogDescription>{typed ? `${effect} ${SUPPORT_MESSAGES.leave}` : effect}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction asChild>
            <Button variant="destructive" onClick={focus.confirm(onConfirm)}>
              Fechar chamado
            </Button>
          </AlertDialogAction>
          <AlertDialogCancel asChild>
            <Button variant="outline">Voltar</Button>
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
