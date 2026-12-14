import { useState, useMemo, useCallback } from 'react'
import { Plus, Pencil, UserCheck, UserX, Shield, User } from 'lucide-react'
import {
  Button, Input, Label, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem, Card, CardHeader, CardTitle, CardContent, Dialog,
  DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/index'
import { DataTable, createDropdownActionsColumn } from '@/components/ui/data-table'
import { useUsuariosQuery } from '@/hooks/queries/useUsuariosQuery'
import { useCriarUsuario } from '@/hooks/mutations/useCriarUsuario'
import { useEditarUsuario } from '@/hooks/mutations/useEditarUsuario'
import { useToggleUsuarioAtivo } from '@/hooks/mutations/useToggleUsuarioAtivo'
import type { ColumnDef, CellContext } from '@tanstack/react-table'
import type { Usuario, RolePerfil } from '@/types/usuario'

// ── Module-level cell renderers ───────────────────────────────────────────────

function NomeCell({ row }: Readonly<CellContext<Usuario, unknown>>) {
  return <span className="font-medium text-slate-900">{row.original.nome}</span>
}

function EmailCell({ row }: Readonly<CellContext<Usuario, unknown>>) {
  return <span className="text-slate-500 text-xs">{row.original.email}</span>
}

function RoleCell({ row }: Readonly<CellContext<Usuario, unknown>>) {
  const isAdmin = row.original.role === 'admin'
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5 border ${
      isAdmin
        ? 'bg-purple-50 text-purple-700 border-purple-200'
        : 'bg-slate-100 text-slate-600 border-slate-200'
    }`}>
      {isAdmin ? <><Shield className="h-3 w-3" />Admin</> : <><User className="h-3 w-3" />Psicólogo</>}
    </span>
  )
}

function AtivoCell({ row }: Readonly<CellContext<Usuario, unknown>>) {
  const ativo = row.original.ativo
  return (
    <span className={`text-xs font-medium rounded-full px-2 py-0.5 border ${
      ativo
        ? 'bg-verde-claro text-verde-texto border-verde/20'
        : 'bg-red-50 text-red-600 border-red-200'
    }`}>
      {ativo ? 'Ativo' : 'Inativo'}
    </span>
  )
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface FormUsuario {
  email: string
  nome: string
  senha: string
  role: RolePerfil
}

const FORM_VAZIO: FormUsuario = { email: '', nome: '', senha: '', role: 'psicologo' }

// ── Component ─────────────────────────────────────────────────────────────────

export function AdminUsuarios() {
  const { data, isPending } = useUsuariosQuery()
  const criarMutation  = useCriarUsuario()
  const editarMutation = useEditarUsuario()
  const toggleMutation = useToggleUsuarioAtivo()

  const [dialogAberto, setDialogAberto] = useState(false)
  const [editando, setEditando] = useState<Usuario | null>(null)
  const [form, setForm] = useState<FormUsuario>(FORM_VAZIO)
  const [erro, setErro] = useState('')

  const usuarios = data?.dados ?? []

  const abrirCriar = useCallback(() => {
    setEditando(null)
    setForm(FORM_VAZIO)
    setErro('')
    setDialogAberto(true)
  }, [])

  const abrirEditar = useCallback((u: Usuario) => {
    setEditando(u)
    setForm({ email: u.email, nome: u.nome, role: u.role, senha: '' })
    setErro('')
    setDialogAberto(true)
  }, [])

  const handleToggle = useCallback((u: Usuario) => {
    toggleMutation.mutate({ id: u.id, ativo: !u.ativo })
  }, [toggleMutation])

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    setErro('')
    try {
      if (editando) {
        await editarMutation.mutateAsync({
          id: editando.id,
          dados: { nome: form.nome, email: form.email, role: form.role },
        })
      } else {
        await criarMutation.mutateAsync(form)
      }
      setDialogAberto(false)
    } catch (err) {
      setErro((err as Error).message)
    }
  }

  const columns = useMemo<ColumnDef<Usuario>[]>(() => [
    { id: 'nome',  accessorKey: 'nome',  header: 'Nome',   enableSorting: true, cell: NomeCell  },
    { id: 'email', accessorKey: 'email', header: 'Email',  cell: EmailCell },
    { id: 'role',  accessorKey: 'role',  header: 'Perfil', cell: RoleCell  },
    { id: 'ativo', accessorKey: 'ativo', header: 'Status', cell: AtivoCell },
    createDropdownActionsColumn<Usuario>(u => [
      { label: 'Editar', icon: Pencil, onClick: abrirEditar },
      {
        label: u.ativo ? 'Desativar' : 'Ativar',
        icon: u.ativo ? UserX : UserCheck,
        destructive: u.ativo,
        separator: true,
        onClick: handleToggle,
      },
    ]),
  ], [abrirEditar, handleToggle])

  const saving = criarMutation.isPending || editarMutation.isPending

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Usuários</CardTitle>
          <Button size="sm" onClick={abrirCriar}>
            <Plus className="h-4 w-4" />
            Novo usuário
          </Button>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <DataTable
            columns={columns}
            data={usuarios}
            isLoading={isPending}
            emptyMessage="Nenhum usuário encontrado."
            getRowId={row => row.id}
          />
        </CardContent>
      </Card>

      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editando ? 'Editar usuário' : 'Novo usuário'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSalvar} className="space-y-4 px-6 pt-2">
            <div className="space-y-1.5">
              <Label>Nome *</Label>
              <Input
                value={form.nome}
                onChange={e => setForm(f => ({ ...f, nome: e.target.value }))}
                placeholder="Nome completo"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Email *</Label>
              <Input
                type="email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                placeholder="email@exemplo.com"
                required
              />
            </div>
            {!editando && (
              <div className="space-y-1.5">
                <Label>Senha *</Label>
                <Input
                  type="password"
                  value={form.senha}
                  onChange={e => setForm(f => ({ ...f, senha: e.target.value }))}
                  placeholder="Mínimo 6 caracteres"
                  required
                  minLength={6}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Perfil</Label>
              <Select value={form.role} onValueChange={v => setForm(f => ({ ...f, role: v as RolePerfil }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="psicologo">Psicólogo</SelectItem>
                  <SelectItem value="admin">Administrador</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {erro && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {erro}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogAberto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
