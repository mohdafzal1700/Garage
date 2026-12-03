/**
 * A drop-in `fetch` that answers /api/* from the in-browser demo backend.
 * Only loaded when VITE_API_MODE=mock (see src/lib/api/client.ts).
 */
import { handleRequest } from './handlers'

const LATENCY_MS: [number, number] = [120, 360]

export const mockFetch: typeof fetch = async (input, init) => {
  const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const url = new URL(href, window.location.origin)
  const method = (init?.method ?? 'GET').toUpperCase()

  // Feel like a real network so loading states are visible and honest.
  const [min, max] = LATENCY_MS
  await new Promise((resolve) => setTimeout(resolve, min + Math.random() * (max - min)))
  if (init?.signal?.aborted) throw new DOMException('The request was aborted.', 'AbortError')

  const response = await handleRequest(method, url, init)
  if (import.meta.env.DEV) {
    console.debug(`%c[demo api] ${method} ${url.pathname}${url.search} → ${response.status}`, 'color:#2563eb')
  }
  return response
}
