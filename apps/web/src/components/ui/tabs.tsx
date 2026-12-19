import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { cn } from '@/lib/utils'

/** Views of one page that change by a choice (shadcn/ui Tabs); `useTabParam` keeps the choice in the address. */
export const Tabs = TabsPrimitive.Root

export function TabsList({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>>) {
  return (
    <TabsPrimitive.List
      className={cn('inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-subtle p-1', className)}
      {...props}
    />
  )
}

export function TabsTrigger({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'inline-flex h-8 items-center justify-center rounded-md px-3 text-sm font-medium text-body transition-colors',
        'hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        // The selected tab is told by its weight and color too, not by the background alone
        'data-[state=active]:bg-surface data-[state=active]:font-semibold data-[state=active]:text-primary-strong data-[state=active]:shadow-sm',
        className,
      )}
      {...props}
    />
  )
}

export function TabsContent({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>>) {
  return (
    <TabsPrimitive.Content
      className={cn('mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', className)}
      {...props}
    />
  )
}
