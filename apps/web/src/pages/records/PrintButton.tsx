import { Button } from '@/components/ui/index'

interface PrintButtonProps {
  label?: string
  disabled?: boolean
  onPrint?: () => void
}

/** The dialog of the browser also saves as PDF (SPEC-010, AC-13). */
export function PrintButton({ label = 'Imprimir ou salvar em PDF', disabled, onPrint = () => window.print() }: Readonly<PrintButtonProps>) {
  return (
    <Button type="button" variant="outline" disabled={disabled} onClick={onPrint} className="print:hidden">
      {label}
    </Button>
  )
}
