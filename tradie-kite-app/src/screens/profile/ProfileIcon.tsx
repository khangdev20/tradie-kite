import React from 'react'
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg'
import { Icon, type IconName } from '@tradiemate/ui-native'

const paths = {
  hat: 'M3.4 15v-1.3A8.6 8.6 0 0 1 9.5 5.5M14.5 5.5a8.6 8.6 0 0 1 6.1 8.2V15m-10.5-4L9.4 5q0-1 1-1h3.2q1 0 1 1l-.7 6M1.6 16.5q0-1.5 1.5-1.5h17.8q1.5 0 1.5 1.5V18q0 1.5-1.5 1.5H3.1q-1.5 0-1.5-1.5Z',
  swap: 'M3 8h17l-4-4m5 12H4l4 4',
  doc: 'M6 2.8h8L19.5 8v11.2q0 2-2 2H6q-2 0-2-2V4.8q0-2 2-2Zm7 0V9h6M8 13h7M8 16.6h4',
  earn: 'M4 20v-6m6 6V9m6 11v-7m5 7V8M3 9l6-5 6 3 6-5',
  receipt: 'M5 3h14v18l-3.4-2-3.6 2-3.6-2L5 21ZM9 8h6m-6 4h4',
  settings:
    'm10 2.5-.6 2.2-2.2 1.2L5 5.4l-2 3.5 1.6 1.6v3L3 15.1l2 3.5 2.2-.5 2.2 1.2.6 2.2h4l.6-2.2 2.2-1.2 2.2.5 2-3.5-1.6-1.6v-3L21 8.9l-2-3.5-2.2.5-2.2-1.2-.6-2.2Z',
  customers: 'M2.5 20c0-7.6 13-7.6 13 0m0-16a3.7 3.7 0 0 1 0 7.2m2 3.6q4 1 4 5.2',
  public: 'M5.2 16c0-3.7 6.6-3.7 6.6 0M15 10h3m-3 4h2',
  website: 'M3 12h18',
}

export type ProfileIconName = keyof typeof paths | IconName

export function ProfileIcon({ name, color, size = 22 }: { name: ProfileIconName; color: string; size?: number }) {
  if (!(name in paths)) return <Icon name={name as IconName} color={color} size={size} />
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <G fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <Path d={paths[name as keyof typeof paths]} />
        {name === 'settings' && <Circle cx="12" cy="12" r="3.3" />}
        {name === 'customers' && <Circle cx="9" cy="7.6" r="3.7" />}
        {name === 'public' && (
          <>
            <Rect x="2" y="4" width="20" height="16" rx="3.2" />
            <Circle cx="8.5" cy="10" r="2" />
          </>
        )}
        {name === 'website' && (
          <>
            <Circle cx="12" cy="12" r="9.4" />
            <Ellipse cx="12" cy="12" rx="4.3" ry="9.4" />
          </>
        )}
      </G>
    </Svg>
  )
}
