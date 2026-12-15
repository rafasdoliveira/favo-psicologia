import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { billingKeys } from '@/hooks/queryKeys'
import { appointmentsApi } from '@/lib/api'
import { useCreateAppointments } from './useAppointmentMutations'

describe('useCreateAppointments', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('SPEC-008 AC-17 · a new appointment makes the totals load again', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create').mockResolvedValue({ appointments: [] })
    const queryClient = new QueryClient()
    const key = billingKeys.summary({ from: '2026-12-01', to: '2026-12-31' })
    queryClient.setQueryData(key, {})
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useCreateAppointments(), { wrapper })

    // Act
    await result.current.mutateAsync({ patientId: 'p1', date: '2026-12-16', time: '14:00', type: 'session' })

    // Assert
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  })
})
