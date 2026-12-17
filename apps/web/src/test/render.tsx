import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, type ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { createQueryClient } from '@/lib/query-client'

function CurrentPath() {
  const location = useLocation()
  return <output data-testid="path">{location.pathname + location.search}</output>
}

/** Renders a page at a route, with the providers of main.tsx; `path` shows where the page navigated. */
export function renderAt(path: InitialEntry, routePath: string, page: ReactElement) {
  const queryClient = createQueryClient({ queries: { staleTime: 0, retry: false, retryDelay: 0 } })
  const user = userEvent.setup()
  const view = render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={routePath} element={page} />
            <Route path="*" element={null} />
          </Routes>
          <CurrentPath />
        </MemoryRouter>
        <Toaster />
      </QueryClientProvider>
    </StrictMode>,
  )
  return { user, queryClient, ...view }
}
