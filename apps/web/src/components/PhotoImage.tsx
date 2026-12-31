import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Image as ImageIcon } from 'lucide-react'
import { clinicKeys, roomKeys } from '@/hooks/queryKeys'
import { API_BASE_URL } from '@/lib/api'
import { cn } from '@/lib/utils'

interface PhotoImageProps {
  /** The address the API gave; without one, there is no photo. */
  src: string | undefined
  alt: string
  className?: string
  /** The whole photo, and not only what fills the space. */
  whole?: boolean
}

const isOver = (src: string) => Number(new URLSearchParams(src.split('?')[1]).get('expires')) <= Date.now()

/** A photo of the place or of a room, or the neutral space where it would be (SPEC-036, AC-11, AC-14, AC-15). */
export function PhotoImage({ src, alt, className, whole }: Readonly<PhotoImageProps>) {
  const queryClient = useQueryClient()
  const [failed, setFailed] = useState<string | null>(null)
  // The network may be back: it is tried again
  useEffect(() => {
    if (failed === null) return
    const again = () => setFailed(null)
    window.addEventListener('online', again)
    window.addEventListener('focus', again)
    return () => {
      window.removeEventListener('online', again)
      window.removeEventListener('focus', again)
    }
  }, [failed])
  if (!src || failed === src) return <NoPhoto className={className}>{src ? 'Foto indisponível' : 'Sem foto'}</NoPhoto>
  return (
    <img
      src={`${API_BASE_URL}${src}`}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        setFailed(src)
        // The page has been open for longer than its addresses are good for: the new ones come with the data
        if (isOver(src)) for (const queryKey of [roomKeys.all, clinicKeys.rooms, clinicKeys.place]) void queryClient.invalidateQueries({ queryKey })
      }}
      className={cn('block bg-subtle', whole ? 'object-contain' : 'object-cover', className)}
    />
  )
}

export function NoPhoto({ className, children }: Readonly<{ className?: string; children: string }>) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-1 bg-subtle p-2 text-center text-sm text-muted', className)}>
      <ImageIcon className="h-5 w-5" aria-hidden="true" />
      {children}
    </div>
  )
}
