import type { ReactNode } from 'react'
import { Brain } from 'lucide-react'
import { buttonStyles, Card, CardContent } from '@/components/ui/index'
import { cn } from '@/lib/utils'

/** Frame of the screens a person sees before signing in. */
export function AuthLayout({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/25 mb-3">
            <Brain className="h-6 w-6 text-primary-strong" />
          </div>
          <p className="text-2xl font-semibold text-ink">Favo</p>
          <h1 className="text-base text-muted mt-1">{title}</h1>
        </div>
        <Card>
          <CardContent className="p-6">{children}</CardContent>
        </Card>
      </div>
    </div>
  )
}

export function FormAlert({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p role="alert" className="text-sm text-danger bg-danger-soft border border-danger/30 rounded-lg px-3 py-2">
      {children}
    </p>
  )
}

export function Notice({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <output className="block text-sm text-body bg-primary-soft/60 border border-primary/30 rounded-lg px-3 py-3">
      {children}
    </output>
  )
}

/** A link that looks like the main button of these screens. */
export const buttonLink = cn(buttonStyles(), 'w-full')
