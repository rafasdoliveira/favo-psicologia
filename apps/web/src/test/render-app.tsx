import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import App from '@/App'
import { AuthProvider } from '@/contexts/AuthContext'
import { Toaster } from '@/components/ui/sonner'
import { createQueryClient } from '@/lib/query-client'

function CurrentLocation() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="location">{location.pathname + location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Voltar do navegador
      </button>
    </>
  )
}

/** Renders the whole app at a path, with the providers of main.tsx. */
export function renderApp(path = '/') {
  const queryClient = createQueryClient({ queries: { staleTime: 0, retry: false, retryDelay: 0 } })
  const user = userEvent.setup()
  const view = render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <AuthProvider>
            <App />
          </AuthProvider>
          <CurrentLocation />
        </MemoryRouter>
        <Toaster />
      </QueryClientProvider>
    </StrictMode>,
  )
  return { user, ...view }
}
