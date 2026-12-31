import type { Prisma } from '../generated/prisma/client'

/**
 * Makes who marks a session as missed and who writes its note wait for each other: inserting a note does not conflict with
 * updating the session, so without this both would be stored (SPEC-025, AC-14, AC-15). What is read after it is up to date.
 */
export async function lockAppointment(tx: Prisma.TransactionClient, accountId: string, id: string) {
  await tx.$queryRaw`SELECT id FROM appointments WHERE id = ${id}::uuid AND account_id = ${accountId}::uuid FOR UPDATE`
}
