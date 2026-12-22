// Keeps the answers of the API for as long as the page is open. Signing out empties it.
import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } })
