import React from 'react'
import { Platform, View } from 'react-native'
import { AppText, Icon, makeStyles, useReducedMotion, useTheme } from '@tradiemate/ui-native'
import Mapbox from '@rnmapbox/maps'
import { AppConfig } from '../../constants/config'
import { polylineToGeoJSON } from '../../utils/polyline'

// Initialize Mapbox with access token
if (AppConfig.mapboxAccessToken) {
  Mapbox.setAccessToken(AppConfig.mapboxAccessToken)
}

interface TradieMapViewProps {
  tradieCoords?: { latitude: number; longitude: number } | null
  destinationCoords?: { latitude: number; longitude: number } | null
  polyline?: string | null
  etaMins?: number | null
  etaStatus?: 'LIVE' | 'STALE' | 'NO SIGNAL' | 'ROUTE UNAVAILABLE'
}

export function TradieMapView({
  tradieCoords,
  destinationCoords,
  polyline,
  etaMins = null,
  etaStatus = 'LIVE',
}: TradieMapViewProps) {
  const styles = useStyles()
  const { colors, scheme } = useTheme()
  const reduced = useReducedMotion()

  // Convert Mapbox encoded polyline or simple coordinates to GeoJSON route line
  const getRouteGeoJSON = (): any => {
    if (!polyline) return null

    const decoded = polylineToGeoJSON(polyline)
    if (decoded) return decoded

    if (tradieCoords && destinationCoords) {
      return {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [
            [tradieCoords.longitude, tradieCoords.latitude],
            [destinationCoords.longitude, destinationCoords.latitude],
          ],
        },
      }
    }
    return null
  }

  const routeGeoJSON = getRouteGeoJSON()

  const eta = destinationCoords && etaMins !== null && (
    <View style={styles.eta}>
      <AppText variant="label" tone={etaStatus === 'LIVE' ? 'accent' : 'warning'}>
        {etaStatus}
      </AppText>
      <AppText variant="bodyStrong" tabular>
        {etaMins} min commute
      </AppText>
    </View>
  )

  if (!AppConfig.mapboxAccessToken || Platform.OS === 'web' || !destinationCoords) {
    return (
      <View style={styles.container}>
        <View style={styles.unavailable}>
          <Icon name="mapPin" size={18} color={colors.textMuted} />
          <AppText variant="bodySm" tone="muted" style={styles.flex}>
            {destinationCoords ? 'Map unavailable' : 'No map location for this job'}
          </AppText>
        </View>
        {eta}
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <Mapbox.MapView style={styles.map} styleURL={scheme === 'dark' ? Mapbox.StyleURL.Dark : Mapbox.StyleURL.Light}>
        {/* Camera fitting to route */}
        <Mapbox.Camera
          zoomLevel={12}
          centerCoordinate={
            tradieCoords
              ? [tradieCoords.longitude, tradieCoords.latitude]
              : [destinationCoords.longitude, destinationCoords.latitude]
          }
          animationDuration={reduced ? 0 : 1000}
        />

        {/* Destination Marker */}
        <Mapbox.PointAnnotation id="destination" coordinate={[destinationCoords.longitude, destinationCoords.latitude]}>
          <View style={[styles.marker, styles.destination]}>
            <Icon name="mapPin" size={20} color={colors.text} />
          </View>
        </Mapbox.PointAnnotation>

        {/* Tradie Location Marker */}
        {tradieCoords && (
          <Mapbox.PointAnnotation id="tradie" coordinate={[tradieCoords.longitude, tradieCoords.latitude]}>
            <View style={styles.marker}>
              <Icon name="navigate" size={18} color={colors.onAccent} />
            </View>
          </Mapbox.PointAnnotation>
        )}

        {/* Route Polyline Layer */}
        {routeGeoJSON && (
          <Mapbox.ShapeSource id="routeSource" shape={routeGeoJSON}>
            <Mapbox.LineLayer
              id="routeLayer"
              style={{
                lineColor: colors.accentText,
                lineWidth: 5,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          </Mapbox.ShapeSource>
        )}
      </Mapbox.MapView>

      {eta}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  container: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.card,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: t.colors.hairline,
  },
  flex: { flex: 1 },
  map: { height: 200 },
  unavailable: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, padding: t.space.m },
  marker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: t.colors.accent,
    borderWidth: 2,
    borderColor: t.colors.onAccent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  destination: { backgroundColor: t.colors.surface, borderColor: t.colors.text },
  eta: {
    padding: t.space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: t.space.s,
    justifyContent: 'space-between',
  },
}))
