import type { ComponentProps } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

/** At the top of a page that belongs to another: the way back, by the name of where it goes. */
export function BackLink({ className, children, ...props }: Readonly<ComponentProps<typeof Link>>) {
  return (
    <Link
      {...props}
      className={cn(
        'inline-flex max-w-full items-center gap-2 rounded-sm text-base font-semibold text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary print:hidden',
        className,
      )}
    >
      <ArrowLeft className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
      <span className="min-w-0 truncate">{children}</span>
    </Link>
  )
}
