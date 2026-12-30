import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { useScreenRead } from '../../src/hooks/useScreenRead'

jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: () => ({ tradieId: 'tradie' }),
}))

it('shares the mount focus read, but refreshes after blur even with a slow request in flight', async () => {
  const events = new Map<string, () => void>()
  const navigation = {
    isFocused: () => true,
    addListener: (event: string, callback: () => void) => {
      events.set(event, callback)
      return () => { events.delete(event) }
    },
  }
  let finish!: (value: string) => void
  const read = jest.fn(async () => 'current')
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  let result!: ReturnType<typeof useScreenRead<string>>
  function Screen({ day }: { day: string }) {
    result = useScreenRead(navigation, read, undefined, day)
    return null
  }

  let tree!: ReactTestRenderer.ReactTestRenderer
  await act(async () => { tree = ReactTestRenderer.create(<Screen day="Mon" />) })
  await act(async () => { events.get('focus')!() })
  expect(read).toHaveBeenCalledTimes(1)
  expect(result.pending).toBe(true)
  await act(async () => {
    events.get('blur')!()
    events.get('focus')!()
  })
  expect(read).toHaveBeenCalledTimes(2)
  await act(async () => { finish('stale') })
  expect(result.data).toBe('current')
  await act(async () => { tree.update(<Screen day="Tue" />) })
  expect(read).toHaveBeenCalledTimes(3)
  await act(async () => { tree.unmount() })
  expect(events.size).toBe(0)
})
