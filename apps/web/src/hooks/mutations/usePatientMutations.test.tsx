import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { patientKeys } from '@/hooks/queryKeys'
import { patientsApi } from '@/lib/api'
import { child } from '@/pages/patients/fixtures'
import { useSetPatientActive } from './usePatientMutations'

describe('useSetPatientActive', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('#40 · a patient made inactive makes the pickers load again', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'setActive').mockResolvedValue({ ...child, active: false })
    const queryClient = new QueryClient()
    const key = [...patientKeys.options(), 'active', '']
    queryClient.setQueryData(key, {})
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useSetPatientActive(child.id), { wrapper })

    // Act
    await result.current.mutateAsync(false)

    // Assert
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  })
})
