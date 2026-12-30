/**
 * Decode a Google/Mapbox encoded polyline (precision 5) into GeoJSON coordinates.
 */
export function decodePolyline(encoded: string): [number, number][] {
  const coordinates: [number, number][] = []
  let index = 0
  let lat = 0
  let lng = 0

  // A precision-5 delta fits in six 5-bit groups. Reject a malformed or
  // incomplete pair instead of decoding a missing byte as a zero delta.
  function readDelta() {
    let result = 0
    let shift = 0
    let byte: number

    do {
      if (index >= encoded.length || shift > 25) return null
      byte = encoded.charCodeAt(index++) - 63
      if (byte < 0 || byte > 63) return null
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    return result & 1 ? ~(result >> 1) : result >> 1
  }

  while (index < encoded.length) {
    const deltaLat = readDelta()
    const deltaLng = readDelta()
    if (deltaLat === null || deltaLng === null) return []
    lat += deltaLat
    lng += deltaLng

    coordinates.push([lng / 1e5, lat / 1e5])
  }

  return coordinates
}

export function polylineToGeoJSON(encoded: string) {
  const coordinates = decodePolyline(encoded)
  if (coordinates.length === 0) return null

  return {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'LineString' as const,
      coordinates,
    },
  }
}
