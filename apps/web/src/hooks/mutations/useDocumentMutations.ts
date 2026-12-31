import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { DeliveryInput, DocumentCreateInput, PsychologicalDocument, RecordCopyInput } from '@favo/shared'
import { documentKeys } from '@/hooks/queryKeys'
import { documentsApi } from '@/lib/api'

function useDocumentMutation<Input>(patientId: string, mutationFn: (input: Input) => Promise<PsychologicalDocument>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Clinical content: the mutation does not keep it after the screen closes
    gcTime: 0,
    onSuccess: (document) => {
      queryClient.setQueryData(documentKeys.detail(patientId, document.id), document)
      return queryClient.invalidateQueries({ queryKey: documentKeys.list(patientId) })
    },
  })
}

/** Creates the draft at the first save, when it has no revision yet. */
export function useSaveDocument(patientId: string) {
  return useDocumentMutation(patientId, ({ id, type, content, revision }: DocumentCreateInput & { revision: number }) =>
    revision === 0 ? documentsApi.create(patientId, { id, type, content }) : documentsApi.save(patientId, id, { revision, content }),
  )
}

export function useIssueDocument(patientId: string) {
  return useDocumentMutation(patientId, ({ id, revision }: { id: string; revision: number }) => documentsApi.issue(patientId, id, revision))
}

/** A copy of the whole record, which is born issued (SPEC-027). */
export function usePrepareRecord(patientId: string) {
  return useDocumentMutation(patientId, (input: RecordCopyInput) => documentsApi.prepareRecord(patientId, input))
}

export function useDeliverDocument(patientId: string, id: string) {
  return useDocumentMutation(patientId, (input: DeliveryInput) => documentsApi.deliver(patientId, id, input))
}
