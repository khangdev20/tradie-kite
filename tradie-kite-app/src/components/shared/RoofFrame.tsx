import React from 'react'
import { View } from 'react-native'
import Svg, { G, Path } from 'react-native-svg'
import { BRAND_01A, makeStyles } from '@tradiemate/ui-native'

/** Decorative timber frame. Keep the drawing in its own column so it never sits under a price. */
export function RoofFrame({ ink }: { ink: string }) {
  const styles = useStyles()
  return (
    <View
      style={styles.frame}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 162 114" preserveAspectRatio="xMaxYMid meet">
        <G fill="none" stroke={ink} strokeWidth={1.25} strokeLinejoin="round" strokeLinecap="round">
          {/* Set-out lines, dimensions and ticks */}
          <G opacity={0.5} strokeWidth={0.8}>
            <Path d="M6 94l85 16m-80-19v9m74 5v9M92 109l56-18m-55 14v8m50-25v8M154 51v40m-4-37h8m-8 34h8" />
            <Path d="M11 89l74 14 58-18-74-14zM11 89l58-18V40" strokeDasharray="3 3" />
          </G>
          {/* Posts, wall plates and eaves */}
          <G opacity={0.86}>
            <Path d="M11 59v30l3 .5v-30M82 72v30l3 1V72M140 55v31l3-1V54M111 64v31l3-1V63" />
            <Path d="M11 59l74 14 58-18M11 62l74 14 58-18M14 73l9-9m59 22-10-12m13 12 10-13m45-4-8-8" />
            <Path d="M4 60l58-18M90 76l58-18M90 73l58-18M48 22l58-18" />
          </G>
          {/* Repeated rafters and front truss */}
          {[1, 2, 3, 4].map((i) => (
            <Path
              key={i}
              opacity={0.76}
              transform={`translate(${i * 14.5} ${i * -4.5})`}
              d="M4 60 48 22 90 73v3L48 25 9 61"
            />
          ))}
          <Path d="M4 60 48 22 90 73v3L48 26 8 61zM47 27v39m3-38v38M29 44l18 22m3 0 17-17M17 61l14-12m35 4 13 19" />
          <Path stroke={BRAND_01A.gold} strokeWidth={2} d="M48 22 106 4l42 51" />
        </G>
      </Svg>
    </View>
  )
}

const useStyles = makeStyles(() => ({
  frame: { height: 84, flex: 1 },
}))
