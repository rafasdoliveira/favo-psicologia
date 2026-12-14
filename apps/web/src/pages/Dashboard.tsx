import { useState, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { Brain, PlusCircle, ClipboardList, Users, LayoutList, MessageCircle, Headphones, FileText } from 'lucide-react'
import { FormAtendimento } from '@/components/FormAtendimento'
import { TabelaAtendimentos } from '@/components/TabelaAtendimentos'
import { AdminAtendimentos } from '@/components/AdminAtendimentos'
import { AdminUsuarios } from '@/components/AdminUsuarios'
import { SuportePsicologo } from '@/components/SuportePsicologo'
import { AdminSuporte } from '@/components/AdminSuporte'
import { Anamneses } from '@/components/Anamneses'
import { AdminAnamneses } from '@/components/AdminAnamneses'
import { AdminPacientes } from '@/components/AdminPacientes'
import type { Anamnese } from '@/types/anamnese'
import { useCriarAtendimento } from '@/hooks/mutations/useCriarAtendimento'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/AppSidebar'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import type { CriarAtendimentoInput } from '@/types/atendimento'
import type { LucideIcon } from 'lucide-react'

type AbaId = 'cadastro' | 'lista' | 'pacientes' | 'anamnese' | 'todos-atendimentos' | 'admin-pacientes' | 'admin-anamneses' | 'usuarios' | 'suporte' | 'admin-suporte'

interface Tab {
  id: AbaId
  label: string
  labelMobile: string
  icon: LucideIcon
  adminOnly?: boolean
  psicologoOnly?: boolean
}

const ALL_TABS: Tab[] = [
  { id: 'cadastro',           label: 'Novo registro',         labelMobile: 'Novo',      icon: PlusCircle,    psicologoOnly: true },
  { id: 'lista',              label: 'Atendimentos',          labelMobile: 'Lista',     icon: ClipboardList, psicologoOnly: true },
  { id: 'pacientes',          label: 'Pacientes',             labelMobile: 'Pacientes', icon: Users,         psicologoOnly: true },
  { id: 'anamnese',           label: 'Anamnese',              labelMobile: 'Anamnese',  icon: FileText,      psicologoOnly: true },
  { id: 'suporte',            label: 'Suporte',               labelMobile: 'Suporte',   icon: MessageCircle, psicologoOnly: true },
  { id: 'todos-atendimentos', label: 'Todos os atendimentos', labelMobile: 'Todos',     icon: LayoutList,    adminOnly: true },
  { id: 'admin-pacientes',    label: 'Pacientes',             labelMobile: 'Pacientes', icon: Users,         adminOnly: true },
  { id: 'admin-anamneses',    label: 'Anamneses',             labelMobile: 'Anamneses', icon: FileText,      adminOnly: true },
  { id: 'usuarios',           label: 'Usuários',              labelMobile: 'Users',     icon: Users,         adminOnly: true },
  { id: 'admin-suporte',      label: 'Suporte',               labelMobile: 'Suporte',   icon: Headphones,    adminOnly: true },
]

interface ToastState { message: string; type: 'ok' | 'erro' }

function Toast({ message, type, onClose }: Readonly<ToastState & { onClose: () => void }>) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500)
    return () => clearTimeout(t)
  }, [message, onClose])

  if (!message) return null
  return (
    <div className={`fixed bottom-20 md:bottom-5 right-4 z-[100] flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white max-w-sm ${
      type === 'erro' ? 'bg-red-600' : 'bg-slate-900'
    }`}>
      {message}
    </div>
  )
}

export function Dashboard() {
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState<AbaId>(isAdmin ? 'todos-atendimentos' : 'cadastro')
  const location = useLocation()
  const navigate = useNavigate()
  // The patients have their own routes (SPEC-004); the other tabs are still the prototype's
  const onPatients = location.pathname === '/patients' || location.pathname.startsWith('/patients/')
  const aba: AbaId = onPatients && !isAdmin ? 'pacientes' : tab
  const setAba = (id: AbaId) => {
    if (id === 'pacientes' && !isAdmin) return navigate('/patients')
    setTab(id)
    if (onPatients) navigate('/')
  }
  const [toast, setToast] = useState<ToastState>({ message: '', type: 'ok' })
  const [pacienteParaAnamnese, setPacienteParaAnamnese] = useState<string | null>(null)
  const [anamneseParaEditar, setAnamneseParaEditar] = useState<Anamnese | null>(null)

  const criarMutation = useCriarAtendimento()

  const concluidaAnamnese = () => {
    setPacienteParaAnamnese(null)
    setAnamneseParaEditar(null)
    setAba('pacientes')
  }

  const tabs = useMemo(
    () => ALL_TABS.filter(t =>
      (!t.adminOnly     || isAdmin) &&
      (!t.psicologoOnly || !isAdmin)
    ),
    [isAdmin]
  )

  const mobileTabs = tabs.filter(t => t.id !== 'usuarios')

  const mostrarToast = (message: string, type: ToastState['type'] = 'ok') =>
    setToast({ message, type })

  const handleSalvar = async (dados: CriarAtendimentoInput) => {
    try {
      const res = await criarMutation.mutateAsync(dados)
      const total = res.totalCriados || 1
      mostrarToast(total > 1 ? `${total} eventos criados!` : 'Atendimento salvo!')
    } catch (e) {
      mostrarToast('Erro: ' + (e as Error).message, 'erro')
    }
  }

  const pageLabel = tabs.find(t => t.id === aba)?.label ?? ''

  return (
    <SidebarProvider>
      <AppSidebar aba={aba} onChangeAba={(id) => setAba(id as AbaId)} />

      <SidebarInset>
        {/* ── Desktop header ── */}
        <header className="hidden md:flex sticky top-0 z-10 h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
          <SidebarTrigger />
          <div className="h-4 w-px bg-slate-200" />
          <span className="text-sm font-medium text-slate-700">{pageLabel}</span>
        </header>

        {/* ── Mobile header ── */}
        <header className="flex md:hidden sticky top-0 z-10 h-14 shrink-0 items-center gap-2.5 border-b border-slate-200 bg-white px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-verde-claro">
            <Brain className="h-4 w-4 text-verde" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 leading-tight">Psycho</p>
            <p className="text-[10px] text-slate-400 leading-tight">Agenda Psicológica</p>
          </div>
          <span className="ml-auto text-xs text-slate-500 font-medium">{pageLabel}</span>
        </header>

        {/* ── Content ── */}
        <div className="flex-1 p-4 md:p-6 pb-24 md:pb-6">
          {aba === 'cadastro' && (
            <FormAtendimento onSalvar={handleSalvar} loading={criarMutation.isPending} />
          )}
          {aba === 'lista' && <TabelaAtendimentos />}
          {aba === 'pacientes' && !isAdmin && <PatientRoutes />}
          {aba === 'anamnese' && !isAdmin && (
            <Anamneses
              pacienteInicial={pacienteParaAnamnese ?? undefined}
              anamneseParaEditar={anamneseParaEditar ?? undefined}
              onConcluir={pacienteParaAnamnese || anamneseParaEditar ? concluidaAnamnese : undefined}
            />
          )}
          {aba === 'suporte'   && !isAdmin && <SuportePsicologo />}
          {aba === 'todos-atendimentos' && isAdmin && <AdminAtendimentos />}
          {aba === 'admin-pacientes' && isAdmin && <AdminPacientes />}
          {aba === 'admin-anamneses' && isAdmin && <AdminAnamneses />}
          {aba === 'usuarios' && isAdmin && <AdminUsuarios />}
          {aba === 'admin-suporte' && isAdmin && <AdminSuporte />}
        </div>

        {/* ── Mobile bottom navigation ── */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 border-t border-slate-200 bg-white">
          <div className="flex">
            {mobileTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setAba(tab.id)}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium transition-colors',
                  aba === tab.id ? 'text-verde' : 'text-slate-400 hover:text-slate-600'
                )}
              >
                <tab.icon className="h-5 w-5" />
                {tab.labelMobile}
              </button>
            ))}
          </div>
        </nav>
      </SidebarInset>

      <Toast
        message={toast.message}
        type={toast.type}
        onClose={() => setToast({ message: '', type: 'ok' })}
      />
    </SidebarProvider>
  )
}
