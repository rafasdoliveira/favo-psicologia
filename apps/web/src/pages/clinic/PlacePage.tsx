import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AUTH_MESSAGES, CLINIC_MESSAGES, formatZipCode, PLACE_AMENITIES, PLACE_AMENITY_LABELS, PHOTO_MESSAGES, placeSchema, STATES, validate } from '@favo/shared'
import type { Photo, Place, PlaceAmenity, State } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { BackLink } from '@/components/BackLink'
import { LoadFailure } from '@/components/LoadFailure'
import { Button } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { dismissNotices, notifySuccess, notifyWarning } from '@/components/ui/sonner'
import { useAuth } from '@/contexts/AuthContext'
import { useSavePlace } from '@/hooks/mutations/useClinicMutations'
import { usePlaceQuery } from '@/hooks/queries/useClinic'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { failureOf } from '@/pages/account/failure'
import { useFocusAfterSaving } from '@/pages/account/useFocusAfterSaving'
import { ChoiceField } from '@/pages/schedule/form-parts'
import type { PickedPhoto } from '@/lib/picked-photo'
import { Amenities, LEAVE_NOT_SENT, LEAVE_SENDING, PAIR, PLACE_SAVED } from './parts'
import { NOTHING_SENDING, PickedPhotos, SentPhotos, savingLabel } from './PhotosField'

const LEAVE = { description: 'O que você preencheu nos dados do local ainda não foi salvo.', stay: 'Continuar editando' }
const STATE_OPTIONS = STATES.map((value) => ({ value, label: value }))

/** `/clinic/place`: where the rooms are (SPEC-033, AC-1 to AC-5). */
export function PlacePage() {
  const { user } = useAuth()
  const query = usePlaceQuery()
  return (
    <div className="space-y-5 lg:space-y-6">
      <BackLink to="/clinic/rooms">Salas</BackLink>
      <div>
        <h1 className="page-title">Dados do local</h1>
        <p className="mt-1 text-base text-muted">É o que aparece para quem procura uma sala.</p>
      </div>
      {query.data ? (
        <PlaceForm place={query.data.place} photos={query.data.photos} accountName={user?.account?.name ?? ''} />
      ) : query.isError ? (
        <LoadFailure onRetry={() => void query.refetch()} />
      ) : (
        <p className="text-sm text-muted">Carregando...</p>
      )}
    </div>
  )
}

interface PlaceTyped extends Record<'name' | 'zipCode' | 'number' | 'street' | 'district' | 'city', string> {
  state: State | ''
  amenities: PlaceAmenity[]
}

function startOf(place: Place | null, accountName: string): PlaceTyped {
  if (place) return { ...place, zipCode: formatZipCode(place.zipCode) }
  return { name: accountName, zipCode: '', number: '', street: '', district: '', city: '', state: '', amenities: [] }
}

function PlaceForm({ place, photos, accountName }: Readonly<{ place: Place | null; photos: Photo[]; accountName: string }>) {
  const navigate = useNavigate()
  const save = useSavePlace()
  // Of when the page opened: the first save already changes what is stored, before this page is left
  const [first] = useState(() => ({ isNew: place === null, form: startOf(place, accountName) }))
  const [form, setForm] = useState(first.form)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  // Of a new place, sent once it is stored (SPEC-036, AC-4)
  const [picked, setPicked] = useState<PickedPhoto[]>([])
  const [{ sending, failed }, setQueue] = useState(NOTHING_SENDING)
  const [position, setPosition] = useState(0)
  const { form: element, focusAfter } = useFocusAfterSaving(save.isPending)
  const isTyped = picked.length > 0 || JSON.stringify(form) !== JSON.stringify(first.form)
  useUnsavedChanges(sending || failed > 0 || isTyped, sending ? LEAVE_SENDING : isTyped ? LEAVE : LEAVE_NOT_SENT)

  const isOpen = useRef(false)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])

  const change = (changes: Partial<PlaceTyped>) => setForm((current) => ({ ...current, ...changes }))
  const text = (field: 'name' | 'number' | 'street' | 'district' | 'city') => ({
    value: form[field],
    error: fields[field],
    onChange: (event: { target: { value: string } }) => change({ [field]: event.target.value }),
  })
  const refuse = (errors: Record<string, string>, message: string) => {
    setFields(errors)
    setFormError(message)
    focusAfter('refused')
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const result = validate(placeSchema, form)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    setFields({})
    setFormError('')
    let missing = failed
    try {
      missing += (await save.mutateAsync({ data: result.data, photos: picked, onSending: setPosition })).notSent
    } catch (error) {
      const failure = failureOf(error)
      return refuse(failure.fields, failure.message)
    }
    if (missing > 0) notifyWarning(PHOTO_MESSAGES.notSent(CLINIC_MESSAGES.placeSaved, missing))
    else notifySuccess(CLINIC_MESSAGES.placeSaved)
    // She may have left the page while it was saving
    if (!isOpen.current) return
    // The form is done: going back does not open it again
    if (first.isNew) navigate('/clinic/rooms/new', { replace: true })
    else navigate('/clinic/rooms', { replace: true, state: PLACE_SAVED })
  }

  const label = first.isNew ? 'Salvar e cadastrar sala' : 'Salvar'
  return (
    <form ref={element} onSubmit={(event) => void handleSubmit(event)} noValidate aria-label="Dados do local">
      <fieldset disabled={save.isPending} className="grid min-w-0 items-start gap-6 lg:grid-cols-2 lg:gap-12">
        <div className="space-y-4">
          <TextField label="Nome do local" autoComplete="organization" {...text('name')} />
          <div className={PAIR}>
            <TextField
              label="CEP"
              mask="zipCode"
              inputMode="numeric"
              autoComplete="postal-code"
              value={form.zipCode}
              onChange={(event) => change({ zipCode: event.target.value })}
              error={fields.zipCode}
            />
            <TextField label="Número" autoComplete="off" {...text('number')} />
          </div>
          <TextField label="Rua" autoComplete="off" {...text('street')} />
          <TextField label="Bairro" autoComplete="off" {...text('district')} />
          <div className={PAIR}>
            <TextField label="Cidade" autoComplete="address-level2" {...text('city')} />
            <ChoiceField label="Estado" error={fields.state}>
              {(props) => <Select {...props} value={form.state} options={STATE_OPTIONS} onChange={(state) => change({ state })} />}
            </ChoiceField>
          </div>
        </div>
        <div className="min-w-0 space-y-6">
          {first.isNew ? (
            <PickedPhotos title="Fotos do local" picked={picked} onChange={setPicked} className="sm:grid-cols-3" />
          ) : (
            <SentPhotos title="Fotos do local" roomId={null} photos={photos} onQueue={setQueue} className="sm:grid-cols-3" />
          )}
          <Amenities
            title="O local tem"
            className="sm:grid-cols-2"
            values={PLACE_AMENITIES}
            labels={PLACE_AMENITY_LABELS}
            chosen={form.amenities}
            onChange={(amenities) => change({ amenities })}
          />
          {formError && <FormAlert>{formError}</FormAlert>}
          <Button type="submit" disabled={sending}>
            {save.isPending || sending ? savingLabel(save.isPending, position, picked.length) : label}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
