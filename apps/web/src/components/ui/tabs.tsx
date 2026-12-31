import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { cn } from '@/lib/utils'

/** Views of one page that change by a choice (shadcn/ui Tabs); `useTabParam` keeps the choice in the address. */
export const Tabs = TabsPrimitive.Root

export function TabsList({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>>) {
  return (
    <TabsPrimitive.List
      className={cn('flex max-w-full gap-5 overflow-x-auto border-b border-line lg:gap-8', className)}
      {...props}
    />
  )
}

export function TabsTrigger({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        // As the parts of a patient
        'whitespace-nowrap rounded-t-sm border-b-[3px] border-transparent px-1 pb-3 pt-1 text-base font-semibold text-muted transition-colors',
        'hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
        'data-[state=active]:border-primary data-[state=active]:text-link',
        className,
      )}
      {...props}
    />
  )
}

export function TabsContent({ className, ...props }: Readonly<React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>>) {
  return (
    <TabsPrimitive.Content
      className={cn('mt-5 lg:mt-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', className)}
      {...props}
    />
  )
}
