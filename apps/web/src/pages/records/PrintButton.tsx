import { Button } from '@/components/ui/index'

/** The dialog of the browser also saves as PDF (SPEC-010, AC-13). */
export function PrintButton({ disabled, onPrint = () => window.print() }: Readonly<{ disabled?: boolean; onPrint?: () => void }>) {
  return (
    <Button type="button" variant="outline" disabled={disabled} onClick={onPrint} className="print:hidden">
      Imprimir ou salvar em PDF
    </Button>
  )
}
