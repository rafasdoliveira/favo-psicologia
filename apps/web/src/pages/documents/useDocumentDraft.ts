import { useState } from 'react'
import { AUTH_MESSAGES, DOCUMENT_MESSAGES, documentProblems, readContent } from '@favo/shared'
import type { DocumentContent, DocumentType } from '@favo/shared'
import { useIssueDocument, useSaveDocument } from '@/hooks/mutations/useDocumentMutations'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { type Fields, readFailure } from '@/pages/schedule/form-parts'

const LEAVE = { description: DOCUMENT_MESSAGES.leave, stay: 'Continuar escrevendo' }

/** A document being written; `revision` is 0 and `savedAt` is null until its first save. */
export interface Draft {
  id: string
  type: DocumentType
  content: DocumentContent
  revision: number
  savedAt: string | null
}

/** What was typed, what is stored of it and why it was refused (SPEC-026, AC-5 to AC-13). */
export function useDocumentDraft(patientId: string, draft: Draft) {
  const { id, type } = draft
  const [content, setContent] = useState(draft.content)
  const [stored, setStored] = useState(draft)
  // `attempt` makes the same refusal be announced again
  const [refusal, setRefusal] = useState<{ fields: Fields; message: string; attempt: number }>({ fields: {}, message: '', attempt: 0 })
  const saving = useSaveDocument(patientId)
  const issuing = useIssueDocument(patientId)
  const changed = JSON.stringify(content) !== JSON.stringify(stored.content)
  useUnsavedChanges(changed, LEAVE)

  const refuse = (fields: Fields, message: string) => setRefusal(({ attempt }) => ({ fields, message, attempt: attempt + 1 }))

  /** Whether it was done; when not, the reason is on the screen. */
  const attempt = async (problems: Fields, message: string, work: () => Promise<unknown>) => {
    if (Object.keys(problems).length > 0) {
      refuse(problems, message)
      return false
    }
    refuse({}, '')
    try {
      await work()
      return true
    } catch (error) {
      const failure = readFailure(error)
      if ('message' in failure) refuse(failure.fields, failure.message)
      return false
    }
  }
  const store = async () => {
    if (!changed && stored.revision > 0) return stored.revision
    const { revision, savedAt } = await saving.mutateAsync({ id, type, content, revision: stored.revision })
    setStored({ id, type, content, revision, savedAt })
    return revision
  }

  return {
    content,
    change: (field: string, value: string) => setContent((current) => ({ ...current, [field]: value })),
    savedAt: stored.savedAt,
    refusal,
    pending: saving.isPending || issuing.isPending,
    issuing: issuing.isPending,
    /** Whether nothing is missing to issue it; when something is, it is on the screen. */
    isComplete: () => {
      const problems = documentProblems(type, content)
      const complete = Object.keys(problems).length === 0
      refuse(problems, complete ? '' : DOCUMENT_MESSAGES.incomplete)
      return complete
    },
    save: () => attempt(readContent(type, content).fields, AUTH_MESSAGES.invalidData, store),
    issue: () =>
      attempt(documentProblems(type, content), DOCUMENT_MESSAGES.incomplete, async () => issuing.mutateAsync({ id, revision: await store() })),
  }
}
