import React from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { AppText, ThemeProvider } from '@tradiemate/ui-native'
import { TradieMapView } from '../../src/components/maps/TradieMapView'

jest.mock('../../src/constants/config', () => ({ AppConfig: { mapboxAccessToken: 'fixture' } }))
jest.mock('@rnmapbox/maps', () => ({
  setAccessToken: jest.fn(),
  MapView: 'JobMap',
  Camera: 'Camera',
  PointAnnotation: 'Pin',
  StyleURL: { Dark: 'dark', Light: 'light' },
}))

const destination = { latitude: -27.46, longitude: 153.02 }

describe('Job detail map', () => {
  let view: ReactTestRenderer

  afterEach(async () => {
    await act(async () => {
      view.unmount()
    })
  })

  it('does not show a fabricated destination or route when the job has no coordinates', async () => {
    await act(async () => {
      view = create(
        <ThemeProvider scheme="light">
          <TradieMapView destinationCoords={null} />
        </ThemeProvider>,
      )
    })
    expect(view.root.findByType(AppText).props.children).toBe('No map location for this job')
    expect(view.root.findAllByType('JobMap' as any)).toHaveLength(0)
  })

  it('keeps a zero-minute estimate visible and includes its source status', async () => {
    await act(async () => {
      view = create(
        <ThemeProvider scheme="light">
          <TradieMapView destinationCoords={destination} etaMins={0} etaStatus="STALE" />
        </ThemeProvider>,
      )
    })
    const labels = view.root.findAllByType(AppText).map(node => [node.props.children].flat().join(''))
    expect(labels).toEqual(['STALE', '0 min commute'])
  })

  it('shows the actual destination when device location is unavailable and uses the selected scheme', async () => {
    await act(async () => {
      view = create(
        <ThemeProvider scheme="dark">
          <TradieMapView destinationCoords={destination} />
        </ThemeProvider>,
      )
    })
    expect(view.root.findByType('JobMap' as any).props.styleURL).toBe('dark')
    expect(view.root.findByType('Camera' as any).props.centerCoordinate).toEqual([153.02, -27.46])
    expect(view.root.findAllByType('Pin' as any)).toHaveLength(1)
    expect(view.root.findAllByType(AppText)).toHaveLength(0)
  })
})
