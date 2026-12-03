/**
 * Thin fetch wrapper tuned for Django REST Framework:
 *  - session cookie auth (`credentials: 'same-origin'`, app and API on one domain)
 *  - CSRF: reads Django's `csrftoken` cookie, sends `X-CSRFToken` on unsafe methods
 *  - DRF error bodies (`{detail}`, `{field: [msg]}`, `{non_field_errors}`) → ApiError
 *
 * In `mock` mode the same requests are answered by an in-browser backend
 * (src/mocks), so every screen exercises the real request/response path.
 */

export const API_MODE: 'mock' | 'live' = import.meta.env.VITE_API_MODE === 'live' ? 'live' : 'mock'
export const IS_DEMO = API_MODE === 'mock'

const API_ROOT = '/api'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

type QueryValue = string | number | boolean | null | undefined
export type Query = Record<string, QueryValue>

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: object
  body?: unknown
  signal?: AbortSignal
  responseType?: 'json' | 'blob'
}

export class ApiError extends Error {
  readonly status: number
  readonly data: unknown
  /** Flattened DRF field errors: `{ phone: '…', 'vehicles.0.registration_number': '…' }` */
  readonly fieldErrors: Record<string, string>

  constructor(status: number, data: unknown) {
    const fieldErrors = flattenFieldErrors(data)
    super(extractMessage(status, data, fieldErrors))
    this.name = 'ApiError'
    this.status = status
    this.data = data
    this.fieldErrors = fieldErrors
  }

  /** DRF + SessionAuthentication answers 403 (not 401) when logged out. */
  get isUnauthenticated() {
    return (
      this.status === 401 ||
      (this.status === 403 && /credentials were not provided|not authenticated/i.test(this.message))
    )
  }
}

function flattenFieldErrors(data: unknown, prefix = '', out: Record<string, string> = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (!prefix && (key === 'detail' || key === 'non_field_errors')) continue
    const path = prefix ? `${prefix}.${key}` : key
    if (Array.isArray(value)) {
      if (value.every((v) => typeof v === 'string')) {
        if (value[0]) out[path] = value[0] as string
      } else {
        value.forEach((v, i) => flattenFieldErrors(v, `${path}.${i}`, out))
      }
    } else if (typeof value === 'string') {
      out[path] = value
    } else if (value && typeof value === 'object') {
      flattenFieldErrors(value, path, out)
    }
  }
  return out
}

function extractMessage(status: number, data: unknown, fieldErrors: Record<string, string>) {
  if (Array.isArray(data) && typeof data[0] === 'string') return data[0]
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    if (typeof d.detail === 'string') return d.detail
    const nfe = d.non_field_errors
    if (Array.isArray(nfe) && typeof nfe[0] === 'string') return nfe[0]
    const first = Object.values(fieldErrors)[0]
    if (first) return first
  }
  if (status === 0) return 'Could not reach the server. Check your connection.'
  if (status >= 500) return 'Something went wrong on the server. Please try again.'
  if (status === 404) return 'Not found.'
  return `Request failed (${status}).`
}

/* -------------------------------------------------------------- transport */

let mockFetchPromise: Promise<typeof fetch> | undefined

function getFetch(): Promise<typeof fetch> {
  if (API_MODE === 'live') return Promise.resolve(window.fetch.bind(window))
  // Code-split: the demo backend is never downloaded in live mode.
  mockFetchPromise ??= import('@/mocks/server').then((m) => m.mockFetch)
  return mockFetchPromise
}

export function getCookie(name: string): string | null {
  const row = document.cookie.split('; ').find((r) => r.startsWith(`${name}=`))
  return row ? decodeURIComponent(row.slice(name.length + 1)) : null
}

export function buildUrl(path: string, query?: object) {
  const url = new URL(`${API_ROOT}${path}`, window.location.origin)
  if (query) {
    for (const [key, value] of Object.entries(query as Query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
    }
  }
  return url.pathname + url.search
}

const unauthenticatedListeners = new Set<() => void>()

/** Subscribe to "session expired / logged out" signals from any request. */
export function onUnauthenticated(listener: () => void) {
  unauthenticatedListeners.add(listener)
  return () => {
    unauthenticatedListeners.delete(listener)
  }
}

async function parseBody(response: Response): Promise<unknown> {
  const type = response.headers.get('content-type') ?? ''
  if (type.includes('application/json')) return response.json().catch(() => null)
  return response.text().catch(() => '')
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'
  const headers = new Headers({ Accept: 'application/json' })
  let body: BodyInit | undefined

  if (options.body instanceof FormData) {
    body = options.body
  } else if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(options.body)
  }

  if (!SAFE_METHODS.has(method)) {
    const token = getCookie('csrftoken')
    if (token) headers.set('X-CSRFToken', token)
  }

  const doFetch = await getFetch()
  let response: Response
  try {
    response = await doFetch(buildUrl(path, options.query), {
      method,
      headers,
      body,
      credentials: 'same-origin',
      signal: options.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, null)
  }

  if (!response.ok) {
    const error = new ApiError(response.status, await parseBody(response))
    if (error.isUnauthenticated) unauthenticatedListeners.forEach((fn) => fn())
    throw error
  }

  if (options.responseType === 'blob') return (await response.blob()) as T
  if (response.status === 204) return undefined as T
  return (await parseBody(response)) as T
}

export function errorMessage(error: unknown, fallback = 'Something went wrong.') {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}
