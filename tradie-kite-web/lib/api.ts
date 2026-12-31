function resolveApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim()
  if (configured) return configured.replace(/\/$/, '')
  if (process.env.NODE_ENV !== 'production') return 'http://localhost:3032'
  // Never default to localhost in production builds (ADR-0177).
  return ''
}

export const API_BASE = resolveApiBase()

/** A non-2xx API answer; `status` lets callers tell "not found" from "try again". */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { signal, cache: "no-store" })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new ApiError(body?.error?.message || `Request failed: ${res.status}`, res.status, body?.error?.code)
  }
  const json = await res.json()
  return json.data as T
}

export async function apiPost<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new ApiError(err?.error?.message || `Request failed: ${res.status}`, res.status, err?.error?.code)
  }
  const json = await res.json()
  return json.data as T
}
