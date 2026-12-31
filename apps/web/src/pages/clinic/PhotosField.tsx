import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react'
import { MAX_CAPTION, MAX_PHOTOS, PHOTO_MESSAGES, PHOTO_TYPES, photoSchema, validate } from '@favo/shared'
import type { Photo } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { NoPhoto, PhotoImage } from '@/components/PhotoImage'
import { Button } from '@/components/ui/index'
import { notifySuccess, notifyWarning } from '@/components/ui/sonner'
import { usePhotoMutations } from '@/hooks/mutations/useClinicMutations'
import { pickedPhotos, type PickedPhoto } from '@/lib/picked-photo'
import { cn } from '@/lib/utils'
import { failureOf } from '@/pages/account/failure'

const TILE = 'aspect-[5/3] w-full rounded-xl'

/** What of the photos already chosen is not stored. */
interface Queue {
  sending: boolean
  failed: number
}
export const NOTHING_SENDING: Queue = { sending: false, failed: 0 }

/** On the button that saves, while it waits. `position` is 0 until the first photo of a new record goes. */
export function savingLabel(saving: boolean, position: number, count: number) {
  if (!saving) return 'Enviando fotos...'
  return position > 0 ? `Enviando foto ${position} de ${count}...` : 'Salvando...'
}

/** What a screen reader says of what just happened; the same text again is another notice. */
function useSaid() {
  const [said, setSaid] = useState({ text: '', times: 0 })
  return { said, say: useCallback((text: string) => setSaid(({ times }) => ({ text, times: times + 1 })), []) }
}

/** The ones that fit: what would be refused does not take the place of the others. */
function fitting(files: File[], free: number) {
  const all = pickedPhotos(files)
  let left = Math.max(free, 0)
  const picked = all.filter(({ error }) => error || left-- > 0)
  return { picked, leftOut: all.length - picked.length }
}
const saidOf = ({ picked, leftOut }: ReturnType<typeof fitting>) => [...new Set(picked.flatMap(({ error }) => error ?? [])), ...(leftOut > 0 ? [PHOTO_MESSAGES.leftOut(leftOut)] : [])].join(' ')

interface PhotoGroupProps {
  title: string
  /** The ones that count for the limit. */
  count: number
  leftOut: number
  said: { text: string; times: number }
  hint?: string
  onPick: (files: File[]) => void
  addButton: Ref<HTMLButtonElement>
  className?: string
  children: ReactNode[]
}

function PhotoGroup({ title, count, leftOut, said, hint, onPick, addButton, className, children }: Readonly<PhotoGroupProps>) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const full = count >= MAX_PHOTOS
  return (
    <fieldset aria-labelledby={id} className="min-w-0 space-y-3">
      <p id={id} className="text-base font-semibold text-ink">
        {title}
      </p>
      {children.length > 0 && <ul className={cn('grid grid-cols-2 items-start gap-x-3 gap-y-5', className)}>{children}</ul>}
      <input
        ref={input}
        type="file"
        multiple
        accept={PHOTO_TYPES.join(',')}
        aria-label={`Escolher: ${title}`}
        tabIndex={-1}
        className="hidden"
        onChange={(event) => {
          onPick([...(event.target.files ?? [])])
          // The same file, chosen again, is another choice
          event.target.value = ''
        }}
      />
      {/* Not `disabled`: it gets the focus of what leaves the list, also when no other photo fits */}
      <Button
        ref={addButton}
        type="button"
        variant="soft"
        aria-disabled={full}
        aria-describedby={`${id}-hint`}
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        onClick={() => !full && input.current?.click()}
      >
        Adicionar fotos
      </Button>
      <p id={`${id}-hint`} className="text-sm text-muted">
        {full && `${PHOTO_MESSAGES.tooMany} `}
        {PHOTO_MESSAGES.noPeople}
        {hint && ` ${hint}`}
      </p>
      {leftOut > 0 && <Problem>{PHOTO_MESSAGES.leftOut(leftOut)}</Problem>}
      <p aria-live="polite" className="sr-only">
        <span key={said.times}>{said.text}</span>
      </p>
    </fieldset>
  )
}

interface PickedPhotosProps {
  title: string
  picked: PickedPhoto[]
  onChange: (picked: PickedPhoto[]) => void
  className?: string
}

/** The photos of what is not stored yet: they wait on this device for it to be saved (SPEC-036, AC-4). */
export function PickedPhotos({ title, picked, onChange, className }: Readonly<PickedPhotosProps>) {
  const addButton = useRef<HTMLButtonElement>(null)
  const { said, say } = useSaid()
  const [leftOut, setLeftOut] = useState(0)
  const count = picked.filter(({ error }) => !error).length
  const pick = (files: File[]) => {
    const fit = fitting(files, MAX_PHOTOS - count)
    setLeftOut(fit.leftOut)
    say(saidOf(fit))
    onChange([...picked, ...fit.picked])
  }
  return (
    <PhotoGroup title={title} count={count} leftOut={leftOut} said={said} addButton={addButton} className={className} onPick={pick}>
      {picked.map((photo, index) => (
        <li key={photo.key} className="min-w-0 space-y-2">
          <FilePreview file={photo.file} />
          {photo.error ? (
            <Problem>{photo.error}</Problem>
          ) : (
            <TextField
              label={`Nome da foto ${index + 1}`}
              value={photo.caption}
              maxLength={MAX_CAPTION}
              autoComplete="off"
              onChange={(event) => onChange(picked.map((other) => (other === photo ? { ...photo, caption: event.target.value } : other)))}
            />
          )}
          <Button
            type="button"
            variant="outline"
            aria-label={`Remover foto ${index + 1}`}
            onClick={() => {
              addButton.current?.focus()
              setLeftOut(0)
              onChange(picked.filter((other) => other !== photo))
            }}
          >
            Remover
          </Button>
        </li>
      ))}
    </PhotoGroup>
  )
}

interface Sending extends PickedPhoto {
  status: 'waiting' | 'sending' | 'failed'
}

interface SentPhotosProps {
  title: string
  /** Null for the place. */
  roomId: string | null
  photos: Photo[]
  /** Its state setter. */
  onQueue: (queue: Queue) => void
  className?: string
}

/** The photos of what is already stored: each one is sent, renamed or removed at once (SPEC-036, AC-1 to AC-3, AC-9, AC-10). */
export function SentPhotos({ title, roomId, photos, onQueue, className }: Readonly<SentPhotosProps>) {
  const { add, rename, remove } = usePhotoMutations(roomId)
  const [queue, setQueue] = useState<Sending[]>([])
  const last = useRef<Promise<void>>(Promise.resolve())
  const addButton = useRef<HTMLButtonElement>(null)
  const { said, say } = useSaid()
  const [leftOut, setLeftOut] = useState(0)
  const [notRemoved, setNotRemoved] = useState<{ id: string; message: string } | null>(null)
  const failed = queue.filter(({ status }) => status === 'failed').length
  const sending = queue.length > failed
  const count = photos.length + queue.length - failed
  useEffect(() => {
    onQueue({ sending, failed })
    return () => onQueue(NOTHING_SENDING)
  }, [sending, failed, onQueue])
  const isOpen = useRef(false)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])

  const set = (key: string, changes: Partial<Sending>) => setQueue((all) => all.map((one) => (one.key === key ? { ...one, ...changes } : one)))
  const drop = (key: string) => setQueue((all) => all.filter((one) => one.key !== key))
  /** After the ones before it, whether they went or not. The ones still waiting when the page is left do not go: it said so. */
  const send = ({ key, file }: PickedPhoto) => {
    last.current = last.current.then(async () => {
      if (!isOpen.current) return
      set(key, { status: 'sending' })
      try {
        await add.mutateAsync(file)
        drop(key)
        say(PHOTO_MESSAGES.sent)
      } catch (error) {
        const { message } = failureOf(error)
        set(key, { status: 'failed', error: message })
        say(message)
      }
    })
  }
  const pick = (files: File[]) => {
    const fit = fitting(files, MAX_PHOTOS - count)
    const { picked } = fit
    setLeftOut(fit.leftOut)
    say(saidOf(fit))
    setQueue((all) => [...all, ...picked.map((one) => ({ ...one, status: one.error ? ('failed' as const) : ('waiting' as const) }))])
    for (const one of picked) if (!one.error) send(one)
  }

  const removePhoto = async (id: string) => {
    setNotRemoved(null)
    try {
      await remove.mutateAsync(id)
    } catch (error) {
      const { message } = failureOf(error)
      setNotRemoved({ id, message })
      return say(message)
    }
    setLeftOut(0)
    notifySuccess(PHOTO_MESSAGES.removed)
    addButton.current?.focus()
  }

  return (
    <PhotoGroup title={title} count={count} leftOut={leftOut} said={said} hint={PHOTO_MESSAGES.atOnce} addButton={addButton} className={className} onPick={pick}>
      {[...photos.map((photo, index) => (
        <li key={photo.id} className="min-w-0 space-y-2">
          <PhotoImage src={photo.small} alt={photo.caption ?? `Foto ${index + 1}`} className={TILE} />
          <CaptionField label={`Nome da foto ${index + 1}`} caption={photo.caption ?? ''} onSave={(caption) => rename.mutateAsync({ id: photo.id, caption })} onSaid={say} />
          <ConfirmDialog
            title="Remover"
            label={`Remover foto ${index + 1}`}
            question="Remover esta foto?"
            description="Ela sai de todas as telas e não pode ser recuperada."
            pending={false}
            actions={[
              {
                label: 'Remover foto',
                danger: true,
                onConfirm: () => void removePhoto(photo.id),
              },
            ]}
          />
          {notRemoved?.id === photo.id && <Problem>{notRemoved.message}</Problem>}
        </li>
      )), ...queue.map((one, index) => (
        <li key={one.key} className="min-w-0 space-y-2">
          <FilePreview file={one.file} />
          {one.status === 'failed' ? <Problem>{one.error}</Problem> : <p className="text-sm text-muted">{one.status === 'sending' ? 'Enviando...' : 'Na fila'}</p>}
          {one.status === 'failed' && (
            <div className="flex flex-wrap gap-2">
              {/* What is wrong in the file itself would be refused again */}
              {one.error !== PHOTO_MESSAGES.file && one.error !== PHOTO_MESSAGES.size && (
                <Button
                  type="button"
                  variant="soft"
                  aria-label={`Tentar novamente a foto ${photos.length + index + 1}`}
                  onClick={() => {
                    addButton.current?.focus()
                    set(one.key, { status: 'waiting', error: undefined })
                    send(one)
                  }}
                >
                  Tentar novamente
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                aria-label={`Descartar a foto ${photos.length + index + 1}`}
                onClick={() => {
                  addButton.current?.focus()
                  setLeftOut(0)
                  drop(one.key)
                }}
              >
                Descartar
              </Button>
            </div>
          )}
        </li>
      ))]}
    </PhotoGroup>
  )
}

/** Saved when it is left, also with Enter or by closing what it is in. */
interface CaptionFieldProps {
  label: string
  caption: string
  onSave: (caption: string) => Promise<unknown>
  onSaid: (text: string) => void
}

function CaptionField({ label, caption, onSave, onSaid }: Readonly<CaptionFieldProps>) {
  const [typed, setTyped] = useState(caption)
  const [error, setError] = useState('')
  // Changed somewhere else, as on her phone: it comes to the field, unless she is changing it
  const [stored, setStored] = useState(caption)
  if (caption !== stored) {
    setStored(caption)
    if (typed.trim() === stored) setTyped(caption)
  }
  /** On its way. */
  const sent = useRef<string | null>(null)
  const isOpen = useRef(true)
  const save = async () => {
    const result = validate(photoSchema, { caption: typed })
    if (!result.success) return setError(result.fields.caption ?? PHOTO_MESSAGES.caption)
    setError('')
    const name = typed.trim()
    if (name === (sent.current ?? stored)) return
    sent.current = name
    try {
      await onSave(name)
      onSaid(PHOTO_MESSAGES.captionSaved)
    } catch (failure) {
      const { message } = failureOf(failure)
      if (isOpen.current) {
        setError(message)
        onSaid(message)
      } else notifyWarning(`O nome da foto não foi salvo. ${message}`)
    } finally {
      if (sent.current === name) sent.current = null
    }
  }
  const leave = useRef(save)
  useEffect(() => {
    leave.current = save
  })
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
      void leave.current()
    }
  }, [])
  return (
    <TextField
      label={label}
      value={typed}
      error={error || undefined}
      maxLength={MAX_CAPTION}
      autoComplete="off"
      onChange={(event) => setTyped(event.target.value)}
      onBlur={() => void save()}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return
        // The rest of the form is saved only by its button
        event.preventDefault()
        void save()
      }}
    />
  )
}

function FilePreview({ file }: Readonly<{ file: File }>) {
  const image = useRef<HTMLImageElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (image.current) image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  if (failed) return <NoPhoto className={TILE}>Sem prévia</NoPhoto>
  return <img ref={image} alt="" onError={() => setFailed(true)} className={cn(TILE, 'block bg-subtle object-cover')} />
}

const Problem = ({ children }: Readonly<{ children: ReactNode }>) => <p className="text-sm text-danger [overflow-wrap:anywhere]">{children}</p>
