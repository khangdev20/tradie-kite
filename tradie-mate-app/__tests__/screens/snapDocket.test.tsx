import React from 'react'
import { AccessibilityInfo } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { Button, ChipGroup, TextField, ThemeProvider } from '@tradiemate/ui-native'
import { SnapDocketScreen } from '../../src/screens/invoices/SnapDocketScreen'

it.each([
  ['invoice', 'Preview invoice', 'Unpaid invoice preview'],
  ['paid', 'Preview paid invoice', 'Paid invoice preview'],
  ['quote', 'Preview quote', 'Quote preview'],
])('previews a %s locally and clears the result after an edit', async (kind, label, result) => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() }
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
  let r!: ReactTestRenderer.ReactTestRenderer
  try {
    await act(async () => {
      r = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <SnapDocketScreen navigation={navigation as any} route={{} as any} />
        </ThemeProvider>,
      )
    })
    await act(async () => r.root.findByType(ChipGroup).props.onChange(kind))
    const action = r.root.findByType(Button)
    expect(action.props.label).toBe(label)
    await act(async () => action.props.onPress())
    expect(announce).toHaveBeenCalledWith(expect.stringContaining('Nothing saved or sent.'))
    expect(r.root.findAllByProps({ children: result }).length).toBeGreaterThan(0)
    await act(async () => r.root.findAllByType(TextField)[0].props.onChangeText(''))
    expect(r.root.findAllByProps({ children: result })).toHaveLength(0)
    expect(action.props.disabled).toBe(true)
    expect(navigation.navigate).not.toHaveBeenCalled()
  } finally {
    announce.mockRestore()
    await act(async () => r?.unmount())
  }
})
