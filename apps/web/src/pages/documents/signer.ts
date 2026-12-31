import type { DocumentSigner, MyAccount } from '@favo/shared'

/** Who signs a document: whoever sees patients has a CRP (SPEC-032). */
export function signerOf({ name, crp }: MyAccount): DocumentSigner {
  return { name, crp: crp ?? '' }
}
