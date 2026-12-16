import * as React from 'react'
import * as CollapsiblePrimitive from '@radix-ui/react-collapsible'
import { PanelLeft, ChevronRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

// ─── Context ─────────────────────────────────────────────────────────────────

interface SidebarContextValue {
  open: boolean
  setOpen: React.Dispatch<React.SetStateAction<boolean>>
  toggleSidebar: () => void
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null)

export function useSidebar() {
  const ctx = React.useContext(SidebarContext)
  if (!ctx) throw new Error('useSidebar must be used within SidebarProvider')
  return ctx
}

// ─── Provider ─────────────────────────────────────────────────────────────────

interface SidebarProviderProps {
  defaultOpen?: boolean
  children: React.ReactNode
}

export function SidebarProvider({ defaultOpen = true, children }: SidebarProviderProps) {
  const [open, setOpen] = React.useState<boolean>(() => {
    try { return localStorage.getItem('psycho:sidebar') !== 'false' } catch { return defaultOpen }
  })

  const toggleSidebar = React.useCallback(() => {
    setOpen(prev => {
      const next = !prev
      try { localStorage.setItem('psycho:sidebar', String(next)) } catch {}
      return next
    })
  }, [])

  return (
    <SidebarContext.Provider value={{ open, setOpen, toggleSidebar }}>
      <div className="flex h-screen overflow-hidden bg-slate-50 print:block print:h-auto print:overflow-visible print:bg-white">
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

interface SidebarProps {
  className?: string
  children: React.ReactNode
}

export function Sidebar({ className, children }: SidebarProps) {
  const { open } = useSidebar()
  return (
    <aside
      data-state={open ? 'expanded' : 'collapsed'}
      className={cn(
        'group/sidebar relative hidden md:flex h-full flex-col border-r border-slate-200 bg-white',
        'transition-[width] duration-300 ease-in-out will-change-[width]',
        open ? 'w-[240px]' : 'w-[52px]',
        className
      )}
    >
      {children}
    </aside>
  )
}

// ─── Layout sections ──────────────────────────────────────────────────────────

export function SidebarHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex h-14 shrink-0 items-center border-b border-slate-100 px-3', className)} {...props} />
  )
}

export function SidebarContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex-1 overflow-y-auto overflow-x-hidden py-2 px-2', className)} {...props} />
  )
}

export function SidebarFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('shrink-0 border-t border-slate-100 px-2 py-2', className)} {...props} />
  )
}

export function SidebarSeparator({ className }: { className?: string }) {
  return <div className={cn('my-1 h-px bg-slate-100 mx-1', className)} />
}

// ─── Group (collapsible section) ──────────────────────────────────────────────

interface SidebarGroupProps {
  defaultOpen?: boolean
  className?: string
  children: React.ReactNode
}

export function SidebarGroup({ defaultOpen = true, className, children }: SidebarGroupProps) {
  const { open: sidebarOpen } = useSidebar()
  const [groupOpen, setGroupOpen] = React.useState(defaultOpen)

  return (
    <CollapsiblePrimitive.Root
      open={sidebarOpen ? groupOpen : true}
      onOpenChange={setGroupOpen}
      className={cn('mb-1', className)}
    >
      {children}
    </CollapsiblePrimitive.Root>
  )
}

export function SidebarGroupLabel({ className, children }: React.HTMLAttributes<HTMLButtonElement>) {
  const { open: sidebarOpen } = useSidebar()

  if (!sidebarOpen) return null

  return (
    <CollapsiblePrimitive.Trigger
      className={cn(
        'flex w-full items-center gap-1.5 rounded-md px-2 py-1.5',
        'text-xs font-medium text-slate-400 uppercase tracking-wider',
        'hover:bg-slate-50 hover:text-slate-600 transition-colors',
        '[&[data-state=open]>svg]:rotate-90',
        className
      )}
    >
      <span className="flex-1 text-left">{children}</span>
      <ChevronRight className="h-3 w-3 shrink-0 transition-transform duration-200" />
    </CollapsiblePrimitive.Trigger>
  )
}

export function SidebarGroupContent({ className, children }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <CollapsiblePrimitive.Content
      className={cn(
        'overflow-hidden',
        'data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up',
        className
      )}
    >
      {children}
    </CollapsiblePrimitive.Content>
  )
}

// ─── Menu ─────────────────────────────────────────────────────────────────────

export function SidebarMenu({ className, ...props }: React.HTMLAttributes<HTMLUListElement>) {
  return <ul className={cn('space-y-0.5 py-0.5', className)} {...props} />
}

export function SidebarMenuItem({ className, ...props }: React.HTMLAttributes<HTMLLIElement>) {
  return <li className={cn('', className)} {...props} />
}

interface SidebarMenuButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isActive?: boolean
  icon?: LucideIcon
}

export function SidebarMenuButton({ className, isActive, icon: Icon, children, ...props }: SidebarMenuButtonProps) {
  const { open: sidebarOpen } = useSidebar()
  return (
    <button
      title={!sidebarOpen && typeof children === 'string' ? children : undefined}
      className={cn(
        'flex w-full items-center rounded-lg py-2 text-sm transition-colors',
        sidebarOpen ? 'gap-3 px-2' : 'justify-center px-0',
        isActive
          ? 'bg-verde-claro text-verde font-medium'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
        className
      )}
      {...props}
    >
      {Icon && <Icon className={cn('shrink-0', sidebarOpen ? 'h-4 w-4' : 'h-5 w-5')} />}
      {sidebarOpen && <span className="flex-1 text-left whitespace-nowrap">{children}</span>}
    </button>
  )
}

// ─── Trigger & Inset ─────────────────────────────────────────────────────────

export function SidebarTrigger({ className }: { className?: string }) {
  const { toggleSidebar } = useSidebar()
  return (
    <button
      onClick={toggleSidebar}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-md',
        'text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors',
        className
      )}
    >
      <PanelLeft className="h-4 w-4" />
      <span className="sr-only">Toggle Sidebar</span>
    </button>
  )
}

export function SidebarInset({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <main className={cn('flex flex-1 flex-col overflow-auto min-w-0 print:block print:overflow-visible', className)} {...props} />
  )
}
