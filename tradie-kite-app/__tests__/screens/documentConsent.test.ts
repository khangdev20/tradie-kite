import { Alert } from 'react-native'
import api from '../../src/services/apiService'
import * as scanning from '../../src/services/imageScanning'
import { documentHeaders } from '../../src/services/documentConsent'

jest.mock('../../src/services/apiService', () => ({ __esModule: true, default: { get: jest.fn() } }))
afterEach(() => { jest.restoreAllMocks(); jest.resetAllMocks() })

it('uses manual review even if an old server would allow OCR', async () => {
  const alert = jest.spyOn(Alert, 'alert')
  const get = api.get as jest.Mock
  get.mockResolvedValue({ data: { canScan: true } })
  expect(await documentHeaders('profile', 'TRADE_LICENCE', 'image/png')).toEqual({ 'X-Expected-Profile-Id': 'profile' })
  expect(alert).not.toHaveBeenCalled()
  expect(get).not.toHaveBeenCalled()
})

it('only opts in the selected file with simulated OCR and never offers a PDF or oversized file', async () => {
  jest.spyOn(scanning, 'imageScanningAvailable').mockReturnValue(true)
  const get = api.get as jest.Mock
  get.mockResolvedValue({ data: { canScan: true } })
  const alert = jest.spyOn(Alert, 'alert')
  const plain = { 'X-Expected-Profile-Id': 'profile' }
  expect(await documentHeaders('profile', 'TRADE_LICENCE', 'application/pdf')).toEqual(plain)
  expect(await documentHeaders('profile', 'TRADE_LICENCE', 'image/jpeg', 6000000)).toEqual(plain)
  expect(get).not.toHaveBeenCalled()
  for (const choice of ['Send to OpenAI', 'Upload only', 'Cancel']) {
    alert.mockImplementationOnce((_title, _message, buttons) => buttons?.find(btn => btn.text === choice)?.onPress?.())
    const selection = await documentHeaders('profile', 'TRADE_LICENCE', 'image/png')
    expect(selection).toEqual(choice === 'Cancel' ? null : choice === 'Upload only' ? plain :
      { ...plain, 'X-OCR-Consent': 'openai' })
  }
  get.mockRejectedValueOnce(new Error('Network unavailable'))
  expect(await documentHeaders('profile', 'TRADE_LICENCE', 'image/png')).toEqual(plain)
  expect(alert).toHaveBeenCalledTimes(3)
})
