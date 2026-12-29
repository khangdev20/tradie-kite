import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, View, type ScrollView } from 'react-native'
import { PhoneField, TextField } from '@tradiemate/ui-native'

/** Reveal only the clipped edge, including the label and any validation message. */
export function useFormScroll() {
  const scroll = useRef<ScrollView>(null)
  const content = useRef<View>(null)
  return useMemo(() => ({
    scroll,
    content,
    reveal(row: View | null) {
      const viewport = scroll.current?.getNativeScrollRef()
      const body = content.current
      if (!row || !viewport || !body) return
      viewport.measureInWindow((_x, top, _width, height) => {
        if (!height) return
        row.measureInWindow((_left, y, _w, h) => {
          const above = y < top
          const below = y + h > top + height
          if (!h || (!above && !below)) return
          body.measureInWindow((_bodyX, bodyY) => {
            const delta = above || h >= height ? y - top - 8 : y + h - top - height + 8
            scroll.current?.scrollTo({ y: Math.max(0, top - bodyY + delta), animated: false })
          })
        })
      })
    },
  }), [])
}

export type FormScroll = ReturnType<typeof useFormScroll>

export function useFieldVisibility(form: FormScroll, message?: string) {
  const row = useRef<View>(null)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) return
    let frame: number | undefined
    const reveal = () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => form.reveal(row.current))
    }
    reveal()
    const listener = Keyboard.addListener('keyboardDidShow', reveal)
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      listener.remove()
    }
  }, [focused, message, form])
  return { row, focused, setFocused }
}

/** Keeps the native input ref and the existing field's accessibility semantics. */
export function FormField({
  form, phone, onFocus, onBlur, ...input
}: React.ComponentProps<typeof TextField> & { form: FormScroll; phone?: boolean }) {
  const { row, setFocused } = useFieldVisibility(form, input.error ?? input.hint)
  const Field = phone ? PhoneField : TextField
  return (
    <View ref={row} collapsable={false}>
      <Field
        {...input}
        placeholder={input.error ? undefined : input.placeholder}
        submitBehavior={input.returnKeyType === 'next' ? 'submit' : 'blurAndSubmit'}
        onFocus={(event) => { setFocused(true); onFocus?.(event) }}
        onBlur={(event) => { setFocused(false); onBlur?.(event) }}
      />
    </View>
  )
}
