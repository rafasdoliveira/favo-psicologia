import { useEffect } from 'react'

/** While a page that can be printed is open: the browser suggests the title as the name of the PDF, so never the patient's name (SPEC-010, AC-16). */
export function usePrintTitle(title: string) {
  useEffect(() => {
    const previous = document.title
    document.title = title
    return () => {
      document.title = previous
    }
  }, [title])
}
