import React, { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Platform, View } from 'react-native'
import Mapbox from '@rnmapbox/maps'
import { AppText, makeStyles, useTheme } from '@tradiemate/ui-native'
import { AppConfig } from '../../constants/config'
import type { StopPin } from '../jobs/dayStops'
import { routeLegs, type Point } from './dayRoute'
import { useDayRoutes } from './useDayRoutes'

type Props = {
  scope: string
  pins: StopPin[]
  remaining: number[]
  refreshVersion?: number
  current?: number
  height: number
  inset: number
}

// Only scheduled stops are used. The map never requests the tradie's location.
export const DayMap = memo(function DayMap({ scope, pins, ...props }: Props) {
  if (!AppConfig.mapboxAccessToken || Platform.OS === 'web' || pins.length < 2) return null
  return <MapPreview key={scope} pins={pins} {...props} />
})

function mapBounds(pins: StopPin[], lines: Point[][]) {
  let [west, south] = pins[0].point
  let east = west
  let north = south
  const include = ([lng, lat]: Point) => {
    west = Math.min(west, lng)
    east = Math.max(east, lng)
    north = Math.max(north, lat)
    south = Math.min(south, lat)
  }
  for (const pin of pins) include(pin.point)
  for (const line of lines) line.forEach(include)
  return {
    ne: [east, north], sw: [west, south],
    paddingLeft: 44, paddingRight: 44, paddingTop: 24, paddingBottom: 42,
  }
}

function routeStroke(lineColor: string, lineWidth: number) {
  return { lineColor, lineWidth, lineJoin: 'round', lineCap: 'round' } as const
}

function MapPreview({ pins, remaining, refreshVersion, current, height, inset }: Omit<Props, 'scope'>) {
  const styles = useStyles()
  const { scheme, colors } = useTheme()
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  // A different schedule may load after a tile failure. Keep a healthy map and its leg cache.
  const pinKey = JSON.stringify(pins)
  useEffect(() => {
    setState(previous => previous === 'error' ? 'loading' : previous)
  }, [pinKey])
  const legs = useMemo(() => routeLegs(pins, remaining), [pins, remaining])
  const onReady = useCallback(() => setState('ready'), [])
  const onError = useCallback(() => setState('error'), [])
  const { lines, fitted } = useDayRoutes(legs, state === 'ready', refreshVersion)
  // Fit the bends once per plan, not after every network response.
  const bounds = useMemo(() => mapBounds(pins, fitted), [pins, fitted])
  const shape = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: lines.map(coordinates => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates },
    })),
  }), [lines])
  useEffect(() => {
    if (state !== 'loading') return
    const timer = setTimeout(() => setState('error'), 8000)
    return () => clearTimeout(timer)
  }, [state])
  if (state === 'error') return null

  return (
    <View
      style={[styles.frame, { height, marginHorizontal: -inset }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Mapbox.MapView
        style={styles.map}
        styleURL={scheme === 'dark' ? Mapbox.StyleURL.Dark : Mapbox.StyleURL.Light}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        scrollEnabled={false}
        scaleBarEnabled={false}
        onDidFinishLoadingMap={onReady}
        onMapLoadingError={onError}
      >
        <Mapbox.Camera animationDuration={0} bounds={bounds} />
        {/* Keep the native source and layers attached across focus and data changes. */}
        <Mapbox.ShapeSource id="day-routes" shape={shape}>
          <Mapbox.LineLayer id="day-route-outline" style={routeStroke(colors.bg, 6)} />
          <Mapbox.LineLayer
            id="day-route"
            aboveLayerID="day-route-outline"
            style={routeStroke(colors.accentText, 3.5)}
          />
        </Mapbox.ShapeSource>
        {pins.map(({ point, stops }) => {
          const active = current != null && stops.includes(current)
          const id = 'visit-' + stops[0]
          return (
            <Mapbox.MarkerView key={id} coordinate={point} allowOverlap>
              <View collapsable={false} style={[styles.pin, active && styles.current]}>
                <AppText variant="caption" weight="600" tabular style={active ? styles.currentText : styles.text}>
                  {stops.join('·')}
                </AppText>
              </View>
            </Mapbox.MarkerView>
          )
        })}
      </Mapbox.MapView>
    </View>
  )
}

const useStyles = makeStyles(t => ({
  frame: { marginTop: t.space.s, backgroundColor: t.colors.ctaTint },
  map: { flex: 1 },
  pin: {
    alignItems: 'center', justifyContent: 'center', minWidth: 28, minHeight: 28, paddingHorizontal: 4,
    borderRadius: t.radius.pill, backgroundColor: t.colors.accent, borderWidth: 2, borderColor: t.colors.bg,
  },
  current: { backgroundColor: t.colors.text },
  text: { color: t.colors.onAccent },
  currentText: { color: t.colors.bg },
}))
