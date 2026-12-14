import type { ReactNode } from 'react'
import { Brain } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/index'

/** Frame of the screens a person sees before signing in. */
export function AuthLayout({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-verde-claro mb-3">
            <Brain className="h-6 w-6 text-verde" />
          </div>
          <p className="text-2xl font-semibold text-slate-900">Favo</p>
          <h1 className="text-sm text-slate-500 mt-1">{title}</h1>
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
    <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
      {children}
    </p>
  )
}

export function Notice({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <output className="block text-sm text-slate-700 bg-verde-claro/40 border border-verde-claro rounded-lg px-3 py-3">
      {children}
    </output>
  )
}

/** A link that looks like the main button of these screens. */
export const buttonLink =
  'inline-flex h-9 w-full items-center justify-center rounded-lg bg-verde px-4 text-sm font-medium text-white hover:bg-verde-escuro'
