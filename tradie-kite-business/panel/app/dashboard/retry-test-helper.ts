import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, vi } from 'vitest'

// Each endpoint fails once. Pages with independent summaries and lists must
// wire each Retry to its own query, including the original filter parameters.
export async function expectRetryRecovery(
  renderPage: () => void,
  responses: Record<string, [body: unknown, recoveredText: string | RegExp]>,
  details: Record<string, unknown> = {},
) {
  const requests = new Map<string, string[]>()
  vi.stubGlobal('fetch', async (url: string) => {
    const path = url.split('?')[0]
    if (path in details) return Response.json(details[path])
    const attempts = requests.get(path) ?? []
    attempts.push(url)
    requests.set(path, attempts)
    if (attempts.length === 1) {
      return Response.json({ error: 'Boom ' + path, code: 'INTERNAL' }, { status: 500 })
    }
    return Response.json(responses[path][0])
  })

  renderPage()
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(Object.keys(responses).length))
  for (const [path, [, recoveredText]] of Object.entries(responses)) {
    const alert = screen.getAllByRole('alert').find(node => within(node).queryByText('Boom ' + path))
    if (!alert) throw new Error('Missing error for ' + path)
    const attempts = requests.get(path)!
    expect(attempts).toHaveLength(1)
    const originalUrl = attempts[0]
    expect(screen.queryByText(recoveredText)).toBeNull()
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
    await screen.findByText(recoveredText)
    expect(attempts).toHaveLength(2)
    expect(attempts[1]).toBe(originalUrl)
    expect(screen.queryByText('Boom ' + path)).toBeNull()
  }
  expect(screen.queryByRole('alert')).toBeNull()
}
