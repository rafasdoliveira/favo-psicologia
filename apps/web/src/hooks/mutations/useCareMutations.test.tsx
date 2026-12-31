import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appointmentKeys, patientKeys } from '@/hooks/queryKeys'
import { careApi } from '@/lib/api'
import { closedCare } from '@/pages/care/fixtures'
import { useCloseCare } from './useCareMutations'

describe('useCloseCare', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('SPEC-025 · AC-18 · #40 · the pickers of patients and the schedule load again', async () => {
    // Arrange
    vi.spyOn(careApi, 'close').mockResolvedValue(closedCare())
    const queryClient = new QueryClient()
    const keys = [[...patientKeys.options(), 'active', ''], patientKeys.detail('p1'), appointmentKeys.detail('a1')]
    for (const key of keys) queryClient.setQueryData(key, {})
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useCloseCare('p1'), { wrapper })

    // Act
    await result.current.mutateAsync({ reason: 'other', date: '2026-12-30', summary: 'Fim.', cancelUpcoming: true })

    // Assert
    expect(keys.map((key) => queryClient.getQueryState(key)?.isInvalidated)).toEqual([true, true, true])
  })
})
