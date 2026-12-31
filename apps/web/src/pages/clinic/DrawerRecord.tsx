import type { ReactNode } from 'react'
import { FormAlert } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { DrawerBody } from '@/components/ui/drawer'

interface DrawerRecordProps<Item> {
  query: { data: unknown; isError: boolean; refetch: () => unknown }
  record: Item | undefined
  notFound: string
  children: (record: Item) => ReactNode
}

/** The form of a record that comes from the list behind the drawer, which may still be loading when it is opened directly. */
export function DrawerRecord<Item>({ query, record, notFound, children }: Readonly<DrawerRecordProps<Item>>) {
  if (record) return children(record)
  return (
    <DrawerBody>
      {query.data ? <FormAlert>{notFound}</FormAlert> : query.isError ? <LoadFailure onRetry={() => void query.refetch()} /> : <p className="text-sm text-muted">Carregando...</p>}
    </DrawerBody>
  )
}
