import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface NoteCardProps {
  title: string
  text: string
  appointmentId: string | null
  /** Between the title and the text. */
  children?: ReactNode
  /** Next to "Ver atendimento". */
  actions?: ReactNode
}

/** Two cards side by side where both fit, and one alone in the whole width. */
export const NOTE_GRID = 'grid items-start gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,35rem),1fr))]'

export const NOTE_LINK = 'font-medium text-primary hover:underline'

/** The whole text of a note, or of one of its versions, with the line breaks. */
export function NoteCard({ title, text, appointmentId, children, actions }: Readonly<NoteCardProps>) {
  const titleId = useId()
  return (
    <article aria-labelledby={titleId} className="space-y-2 rounded-xl border border-line bg-surface p-4 text-sm">
      <h2 id={titleId} className="font-semibold text-ink">
        {title}
      </h2>
      {children}
      <p className="max-w-[75ch] whitespace-pre-wrap break-words text-base text-body">{text}</p>
      {(appointmentId || actions) && (
        <div className="flex flex-wrap gap-4">
          {appointmentId && (
            <Link to={`/schedule/${appointmentId}`} className={NOTE_LINK}>
              Ver atendimento
            </Link>
          )}
          {actions}
        </div>
      )}
    </article>
  )
}
