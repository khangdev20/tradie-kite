import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import { AppText, Button, ThemeProvider } from '@tradiemate/ui-native'
import { ActivityFilters, GroupHeading } from '../../src/components/shared/ActivityFilters'

it('keeps the count inline and announces the group without the decorative separator', () => {
  let tree!: Renderer.ReactTestRenderer
  act(() => {
    tree = Renderer.create(
      <ThemeProvider scheme="dark">
        <GroupHeading item={{ id: 'due', heading: 'Overdue', count: 12 }} />
      </ThemeProvider>,
    )
  })
  const header = tree.root.findByProps({ accessibilityRole: 'header' })
  expect(header.props.accessibilityLabel).toBe('Overdue, 12')
  const [label] = header.findAllByType(AppText)
  const [title, count] = label.props.children
  expect(title).toBe('Overdue')
  expect(count.props.children).toBe(' ·\u00a012')
  act(() => tree.unmount())
})

it('discards unconfirmed choices and clears an incompatible invoice date when status changes', () => {
  jest.useFakeTimers()
  const onApply = jest.fn()
  const onClear = jest.fn()
  let tree!: Renderer.ReactTestRenderer
  act(() => {
    tree = Renderer.create(
      <ThemeProvider scheme="light">
        <ActivityFilters
          fields={[
            {
              label: 'Status',
              options: [
                { value: 'unpaid', label: 'Unpaid' },
                { value: 'paid', label: 'Paid' },
              ],
              dateByValue: { unpaid: 'Due date', paid: 'Payment date' },
            },
          ]}
          selection={{ values: ['unpaid'], period: { kind: 'week' } }}
          onApply={onApply}
          onClear={onClear}
        />
      </ThemeProvider>,
    )
  })
  const press = (label: string) => {
    const button = tree.root
      .findAll(node => typeof node.props.onPress === 'function')
      .find(
        node =>
          node.props.accessibilityLabel === label ||
          node.findAllByType(AppText).some(t => t.props.children === label),
      )
    if (!button) throw Error(label)
    act(() => button.props.onPress())
  }
  press('All filters')
  const backdrop = tree.root.findAll(node => node.props.accessible === false && typeof node.props.onPress === 'function')[0]
  expect(backdrop?.props).toMatchObject({ focusable: false, importantForAccessibility: 'no-hide-descendants' })
  press('Paid')
  press('Close filters')
  expect(onApply).not.toHaveBeenCalled()
  press('Status, Unpaid')
  press('Paid')
  act(() => tree.root.findByType(Button).props.onPress())
  expect(onApply).toHaveBeenCalledWith({ values: ['paid'], period: { kind: 'all' } })
  press('Clear all')
  expect(onClear).toHaveBeenCalledTimes(1)
  act(() => {
    jest.runOnlyPendingTimers()
    tree.unmount()
  })
  jest.useRealTimers()
})
