export const TABS = [
  { label: 'Visão geral', path: '' },
  { label: 'Acompanhamento', path: '/care' },
  { label: 'Anamnese', path: '/anamnesis' },
  { label: 'Evoluções', path: '/notes' },
  { label: 'Documentos', path: '/documents' },
  { label: 'Financeiro', path: '/finances' },
  { label: 'Cadastro', path: '/registration' },
] as const

/** What the address of the anamnesis has while it is chosen, filled in or corrected, in a page without the tabs. */
const FILLING = ['section', 'model', 'edit']

export function isFillingAnamnesis(pathname: string, search: string) {
  const params = new URLSearchParams(search)
  return pathname.endsWith('/anamnesis') && FILLING.some((key) => params.has(key))
}
