import { Button } from '@/components/ui/index'

/** The dialog of the browser also saves as PDF (SPEC-010, AC-13). */
export function PrintButton({ disabled }: Readonly<{ disabled?: boolean }>) {
  return (
    <Button type="button" variant="outline" disabled={disabled} onClick={() => window.print()} className="print:hidden">
      Imprimir ou salvar em PDF
    </Button>
  )
}
