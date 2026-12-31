import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ROOM_MESSAGES } from '@favo/shared'
import { AuthLayout, FormAlert } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { Button, buttonStyles } from '@/components/ui/index'
import { useAcceptInvite } from '@/hooks/mutations/useRoomMutations'
import { useRentalInviteQuery } from '@/hooks/queries/useRooms'
import { notifySuccess } from '@/components/ui/sonner'
import { useAuth } from '@/contexts/AuthContext'
import { ApiRequestError, isFinalRefusal } from '@/lib/api'
import { cn } from '@/lib/utils'
import { MY_RENTALS } from '@/pages/rooms/search'
import { failureOf } from './account/failure'

/** Who only sublets rooms has no rentals to follow. */
function messageOf(error: unknown) {
  return error instanceof ApiRequestError && error.status === 403 ? 'O convite é para quem atende pacientes, e esta conta não atende. Saia e entre com a conta certa.' : failureOf(error).message
}

/** `/rental-invite?token=`: who sublets invites a renter to see the own rentals (SPEC-035, AC-29, AC-30). */
export function RentalInvitePage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const invite = useRentalInviteQuery(token)
  const accept = useAcceptInvite(token)
  const navigate = useNavigate()
  const { user } = useAuth()
  return <AuthLayout title="Convite">{content()}</AuthLayout>

  function content() {
    const failure = accept.error ?? invite.error
    if (!token || isFinalRefusal(failure)) {
      return (
        <div className="space-y-4">
          <FormAlert takesFocus={accept.isError}>{token && failure ? messageOf(failure) : ROOM_MESSAGES.invalidInvite}</FormAlert>
          <Link to="/" className={buttonStyles({ variant: 'outline' })}>
            Ir para o início
          </Link>
        </div>
      )
    }
    if (!invite.data) {
      return invite.isError ? <LoadFailure message={failureOf(invite.error).message} onRetry={() => void invite.refetch()} /> : <p className="text-sm text-muted">Carregando...</p>
    }
    const { placeName } = invite.data
    const accepted = () => {
      notifySuccess(ROOM_MESSAGES.inviteAccepted(placeName))
      navigate(MY_RENTALS, { replace: true })
    }
    return (
      <div className="space-y-5 [overflow-wrap:anywhere]">
        <p className="text-base text-body">{placeName} convidou você para ver as locações que faz lá.</p>
        <p className="text-base text-body">Você entrou como {user?.name}. Se esta conta não é a sua, saia dela e abra de novo o link do e-mail.</p>
        {accept.isError && <FormAlert>{failureOf(accept.error).message}</FormAlert>}
        <Button className="w-full" disabled={accept.isPending} onClick={() => accept.mutate(undefined, { onSuccess: accepted })}>
          {accept.isPending ? 'Aceitando...' : 'Aceitar convite'}
        </Button>
        <Link to="/" className={cn(buttonStyles({ variant: 'outline' }), 'w-full')}>
          Agora não
        </Link>
      </div>
    )
  }
}
