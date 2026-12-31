import { BLOCK_MESSAGES, BLOCK_REASON_LABELS, blockPeriodText } from '@favo/shared'
import type { ScheduleBlock } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button, buttonStyles } from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useRemoveBlock } from '@/hooks/mutations/useScheduleMutations'
import { failureOf } from '@/pages/account/failure'
import { blockTimeText } from './block-format'

/** A block in a day of the schedule, which opens it to unblock (SPEC-030, AC-13 and AC-18). */
export function BlockInDay({ block, onRemoved }: Readonly<{ block: ScheduleBlock; onRemoved: () => void }>) {
  return (
    <Dialog>
      <DialogTrigger className="flex h-full w-full flex-wrap content-start gap-x-1 overflow-hidden rounded-md border border-dashed border-field bg-subtle px-2 py-1 text-left text-xs leading-4 text-body hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <span className="font-semibold">{BLOCK_REASON_LABELS[block.reason]}</span> <span>{blockTimeText(block)}</span>
      </DialogTrigger>
      <DialogContent>
        <BlockDetails block={block} onRemoved={onRemoved} />
      </DialogContent>
    </Dialog>
  )
}

function BlockDetails({ block, onRemoved }: Readonly<{ block: ScheduleBlock; onRemoved: () => void }>) {
  const remove = useRemoveBlock()
  const unblock = () => {
    dismissNotices()
    // The block leaves the schedule, and this window with it
    remove.mutateAsync(block.id).then(
      () => {
        notifySuccess(BLOCK_MESSAGES.removed)
        onRemoved()
      },
      // The window shows it
      () => {},
    )
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{BLOCK_REASON_LABELS[block.reason]}</DialogTitle>
        <DialogDescription>
          {blockPeriodText(block)}
          {block.startTime && `, ${blockTimeText(block)}`}
          {block.weekly && '. Desbloquear vale para todas as semanas.'}
        </DialogDescription>
      </DialogHeader>
      {remove.isError && <FormAlert>{failureOf(remove.error).message}</FormAlert>}
      <DialogFooter>
        <Button disabled={remove.isPending} onClick={unblock}>
          {remove.isPending ? 'Desbloqueando...' : 'Desbloquear'}
        </Button>
        <DialogClose className={buttonStyles({ variant: 'outline' })}>Voltar</DialogClose>
      </DialogFooter>
    </>
  )
}
