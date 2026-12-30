import React from 'react'
import { Alert, Modal } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { Button, Screen, TextField, ThemeProvider } from '@tradiemate/ui-native'
import { TradeTypeScreen } from '../../src/screens/auth/TradeTypeScreen'
import { ApiError } from '../../src/services/apiService'
import { ABNScreen } from '../../src/screens/auth/ABNScreen'
import { DocumentUploadScreen } from '../../src/screens/onboarding/DocumentUploadScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

const mockLogout = jest.fn()
const mockSetUserProfile = jest.fn()
const mockUploadOnboardingDocument = jest.fn()
const mockFetchOnboardingStatus = jest.fn()
const mockTakePhoto = jest.fn()

jest.mock('react-native-vision-camera', () => ({
  Camera: ({ ref }: { ref: React.Ref<unknown> }) => {
    require('react').useImperativeHandle(ref, () => ({ takePhoto: mockTakePhoto }))
    return null
  },
  useCameraDevice: () => ({ id: 'back' }),
  useCameraPermission: () => ({ hasPermission: true }),
}))

let mockAuthState: any = {
  firstName: 'Dave',
  uploadedDocuments: [],
  requiredDocuments: ['TRADE_LICENCE', 'PUBLIC_LIABILITY'],
  uploadOnboardingDocument: mockUploadOnboardingDocument,
  fetchOnboardingStatus: mockFetchOnboardingStatus,
  setUserProfile: mockSetUserProfile,
  logout: mockLogout,
  isLoading: false,
}

jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (selector?: (s: any) => any) =>
    selector ? selector(mockAuthState) : mockAuthState,
}))

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: {
    get: jest.fn(() => Promise.resolve({ success: true, data: {} })),
    post: jest.fn(() => Promise.resolve({ success: true, data: {} })),
    patch: jest.fn(() => Promise.resolve({ success: true, data: {} })),
  },
  ApiError: class ApiError extends Error {},
}))

const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(node)
  })
  live.push(r!)
  return r!
}

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
  jest.clearAllMocks()
  mockAuthState = {
    firstName: 'Dave',
    uploadedDocuments: [],
    requiredDocuments: ['TRADE_LICENCE', 'PUBLIC_LIABILITY'],
    uploadOnboardingDocument: mockUploadOnboardingDocument,
    fetchOnboardingStatus: mockFetchOnboardingStatus,
    setUserProfile: mockSetUserProfile,
    logout: mockLogout,
    isLoading: false,
  }
})

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}

const hasText = (r: Renderer, text: string) =>
  r.root
    .findAll((n) => String(n.type) === 'Text')
    .some((n) => collectText(n.props.children).includes(text))

const hasExactText = (r: Renderer, text: string) =>
  r.root
    .findAll((n) => String(n.type) === 'Text')
    .some((n) => collectText(n.props.children).trim() === text)

describe('ADR-0069 Onboarding & Auth upgrade (Batch 2)', () => {
  describe('TradeTypeScreen (Step 1 of 3)', () => {
    it.each(['light', 'dark'] as const)(
      'renders Step 1 of 3, title-case trade cards, and navigates on Continue (%s)',
      async (scheme) => {
        const navigation = { navigate: jest.fn(), goBack: jest.fn() }
        const r = await render(
          <ThemeProvider scheme={scheme}>
            <TradeTypeScreen navigation={navigation} />
          </ThemeProvider>,
        )

        expect(r.root.findByType(Screen).props.insetTop).toBe(true)
        expect(hasText(r, 'Step 1 of 3')).toBe(true)
        expect(hasText(r, 'What’s your trade?')).toBe(true)
        expect(hasExactText(r, 'Plumber')).toBe(true)
        expect(hasExactText(r, 'Electrician')).toBe(true)
        expect(hasExactText(r, 'PLUMBER')).toBe(false)

        // Continue is disabled until a trade is selected
        const continueBtn = r.root
          .findAll((n) => n.props?.accessibilityRole === 'button')
          .find((n) => collectText(n.props.children).includes('Continue'))
        expect(continueBtn).toBeDefined()
        expect(continueBtn?.props.disabled).toBe(true)

        // Select Plumber radio card
        const plumberCard = r.root
          .findAll((n) => n.props?.accessibilityRole === 'radio')
          .find((n) => String(n.props.accessibilityLabel || '').startsWith('Plumber'))
        expect(plumberCard).toBeDefined()
        expect(plumberCard?.props.accessibilityState?.selected).toBe(false)

        await act(async () => {
          plumberCard?.props.onPress()
        })

        const selectedPlumberCard = r.root
          .findAll((n) => n.props?.accessibilityRole === 'radio')
          .find((n) => String(n.props.accessibilityLabel || '').startsWith('Plumber'))
        expect(selectedPlumberCard?.props.accessibilityState?.selected).toBe(true)

        const enabledContinueBtn = r.root
          .findAll((n) => n.props?.accessibilityRole === 'button')
          .find((n) => collectText(n.props.children).includes('Continue'))
        expect(enabledContinueBtn?.props.disabled).toBe(false)

        await act(async () => {
          enabledContinueBtn?.props.onPress()
        })
        expect(navigation.navigate).toHaveBeenCalledWith('ABN', { tradeType: 'PLUMBER' })

        // Sign out button calls logout
        const signOutBtn = r.root
          .findAll((n) => n.props?.accessibilityRole === 'button')
          .find((n) => collectText(n.props.children).includes('Sign out'))
        await act(async () => {
          signOutBtn?.props.onPress()
        })
        expect(mockLogout).toHaveBeenCalledTimes(1)
      },
    )
  })

  describe('ABNScreen (Step 2 of 3)', () => {
    it('shows the missing surname after blur and clears it when corrected', async () => {
      const r = await render(
        <ThemeProvider scheme="light">
          <ABNScreen route={{ params: { tradeType: 'PLUMBER' } }} navigation={{}} />
        </ThemeProvider>,
      )
      const surname = () => r.root.findAllByType(TextField).find(field => field.props.label === 'Last Name')!
      expect(surname().props.error).toBeUndefined()
      expect(surname().props.submitBehavior).toBe('submit')
      await act(async () => { surname().props.onBlur() })
      expect(surname().props.error).toBe('Enter your last name.')
      await act(async () => { surname().props.onChangeText('Nguyen') })
      expect(surname().props.error).toBeUndefined()
    })

    it('keeps the form and current decision when the shared Privacy Policy is dismissed', async () => {
      const r = await render(
        <ThemeProvider scheme="dark">
          <ABNScreen route={{ params: { tradeType: 'PLUMBER' } }} navigation={{}} />
        </ThemeProvider>,
      )
      const surname = () => r.root.findAllByType(TextField).find(field => field.props.label === 'Last Name')!
      const privacy = () => r.root.findAll(n => n.props.accessibilityRole === 'link' &&
        n.props.accessibilityLabel === 'Privacy Policy' && typeof n.props.onPress === 'function')[0]
      await act(async () => { surname().props.onChangeText('Sample') })
      await act(async () => { privacy().props.onPress() })
      expect(hasText(r, 'Draft — pending Australian legal review')).toBe(true)
      expect(hasText(r, '2026-12-31')).toBe(true)
      expect(hasText(r, 'We do not send your receipts or documents to OpenAI')).toBe(true)
      expect(hasText(r, 'Textract')).toBe(false)
      const openModal = () => r.root.findAllByType(Modal).find(modal => modal.props.visible)!
      await act(async () => { openModal().props.onRequestClose() })
      expect(privacy().props.accessibilityValue.text).toBe('Not accepted')
      expect(surname().props.value).toBe('Sample')
      await act(async () => { privacy().props.onPress() })
      await act(async () => { r.root.findAllByType(Button).find(button => button.props.label === 'I Accept')!.props.onPress() })
      expect(privacy().props.accessibilityValue.text).toBe('Accepted')
      await act(async () => { privacy().props.onPress() })
      await act(async () => {
        openModal().findAll(n => typeof n.props.onAccessibilityEscape === 'function')[0].props.onAccessibilityEscape()
      })
      expect(privacy().props.accessibilityValue.text).toBe('Accepted')
      expect(surname().props.value).toBe('Sample')
    })

    it('requires a fresh review after a version mismatch without clearing business details', async () => {
      const mismatch = Object.assign(new ApiError('Out of date'), { code: 'PRIVACY_VERSION_MISMATCH' })
      mockAuthState.submitOnboardingProfile = jest.fn().mockRejectedValueOnce(mismatch)
      const navigation = { navigate: jest.fn() }
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      try {
        const r = await render(
          <ThemeProvider scheme="light">
            <ABNScreen route={{ params: { tradeType: 'PLUMBER' } }} navigation={navigation} />
          </ThemeProvider>,
        )
        const field = (label: string) => r.root.findAllByType(TextField).find(n => n.props.label === label)!
        const button = (label: string) => r.root.findAllByType(Button).find(n => n.props.label === label)!
        await act(async () => {
          field('Last Name').props.onChangeText('Sample')
          field('Email Address').props.onChangeText('sample@example.invalid')
          field('Mobile Number').props.onChangeText('0400000000')
          await field('ABN (Australian Business Number)').props.onChangeText('51824753556')
          field('Business/Entity Name').props.onChangeText('Sample')
        })
        for (const name of ['Terms', 'Privacy']) {
          expect(button('Activate Profile').props.disabled).toBe(true)
          const link = r.root.findAll(n => n.props.accessibilityRole === 'link' &&
            n.props.accessibilityLabel?.startsWith(name) && typeof n.props.onPress === 'function')[0]
          await act(async () => { link.props.onPress() })
          await act(async () => { button('I Accept').props.onPress() })
        }
        expect(button('Activate Profile').props.disabled).toBe(false)
        await act(async () => { await button('Activate Profile').props.onPress() })
        expect(alert).toHaveBeenCalledWith('Agreements have changed', expect.stringContaining('Update TradieKite'))
        expect(alert).toHaveBeenCalledTimes(1)
        expect(navigation.navigate).not.toHaveBeenCalled()
        expect(button('Activate Profile').props.disabled).toBe(true)
        expect(field('Business/Entity Name').props.value).toBe('Sample')
      } finally {
        alert.mockRestore()
      }
    })

    it.each(['light', 'dark'] as const)(
      'renders Step 2 of 3, grouped sections, and accepts Terms & Conditions modal (%s)',
      async (scheme) => {
        const navigation = { navigate: jest.fn(), goBack: jest.fn() }
        const r = await render(
          <ThemeProvider scheme={scheme}>
            <ABNScreen route={{ params: { tradeType: 'PLUMBER' } }} navigation={navigation} />
          </ThemeProvider>,
        )

        expect(hasText(r, 'Step 2 of 3')).toBe(true)
        expect(hasText(r, 'Personal details')).toBe(true)
        expect(hasText(r, 'Business & ABN')).toBe(true)
        expect(hasText(r, 'Legal Agreements')).toBe(true)
        expect(hasText(r, 'Still needed:')).toBe(true)

        // Open Terms & Conditions consent modal
        const tosRow = r.root
          .findAll((n) => n.props?.accessibilityRole === 'link')
          .find((n) => String(n.props.accessibilityLabel || '').includes('Terms & Conditions'))
        expect(tosRow).toBeDefined()
        expect(tosRow?.props.accessibilityValue.text).toBe('Not accepted')

        await act(async () => {
          tosRow?.props.onPress()
        })

        expect(hasText(r, '2026-12-31')).toBe(true)
        expect(hasText(r, 'OpenAI')).toBe(true)
        expect(hasText(r, 'Textract')).toBe(false)
        expect(hasText(r, 'I Accept')).toBe(true)
        const acceptBtn = r.root
          .findAll((n) => n.props?.accessibilityRole === 'button')
          .find((n) => collectText(n.props.children).includes('I Accept'))
        await act(async () => {
          acceptBtn?.props.onPress()
        })

        const checkedTosRow = r.root
          .findAll((n) => n.props?.accessibilityRole === 'link')
          .find((n) => String(n.props.accessibilityLabel || '').includes('Terms & Conditions'))
        expect(checkedTosRow?.props.accessibilityValue.text).toBe('Accepted')
      },
    )
  })

  describe('DocumentUploadScreen (Step 3 of 3)', () => {
    it.each(['light', 'dark'] as const)(
      'renders Step 3 of 3 with plain-English document names and statuses (%s)',
      async (scheme) => {
        const r = await render(
          <ThemeProvider scheme={scheme}>
            <DocumentUploadScreen />
          </ThemeProvider>,
        )

        expect(r.root.findByType(Screen).props.insetTop).toBe(true)
        expect(hasText(r, 'Step 3 of 3')).toBe(true)
        expect(hasText(r, 'Document Verification')).toBe(true)
        expect(hasText(r, 'Trade Licence')).toBe(true)
        expect(hasText(r, 'Public Liability Insurance')).toBe(true)
        expect(hasText(r, 'Required')).toBe(true)
        expect(hasText(r, 'Take photo')).toBe(true)
        const scans = r.root.findAllByType(Button).filter(button => button.props.label === 'Take photo')
        expect(scans.map(button => button.props.variant)).toEqual(['primary', 'secondary'])

        // Must never expose raw enum strings to users
        expect(hasExactText(r, 'TRADE_LICENCE')).toBe(false)
        expect(hasExactText(r, 'PUBLIC_LIABILITY')).toBe(false)
        expect(hasExactText(r, 'MISSING')).toBe(false)
      },
    )

    it('lets the tradie replace rejected credentials without resubmitting documents under review', async () => {
      mockAuthState = {
        ...mockAuthState,
        uploadedDocuments: [
          { doc_type: 'TRADE_LICENCE', status: 'UNDER_REVIEW' },
          { doc_type: 'PUBLIC_LIABILITY_INSURANCE', status: 'REJECTED', rejection_reason: 'Include your policy dates.' },
        ],
        requiredDocuments: ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE'],
      }
      const r = await render(<ThemeProvider scheme="light"><DocumentUploadScreen /></ThemeProvider>)
      expect(hasText(r, 'Under review')).toBe(true)
      expect(hasText(r, 'Needs attention')).toBe(true)
      expect(hasText(r, 'Include your policy dates.')).toBe(true)
      expect(hasText(r, 'Choose file')).toBe(true)
      expect(hasText(r, 'Check Status')).toBe(false)
      expect(hasText(r, '1 of 2 uploaded')).toBe(true)
      const next = r.root.findAllByType(Button).filter(button => button.props.variant === 'primary')
      expect(next.map(button => button.props.label)).toEqual(['Re-upload'])
    })

    it('keeps the camera active until capture finishes and uploads only once on rapid taps', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      let finish!: (value: { path: string }) => void
      mockTakePhoto.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
      try {
        const r = await render(<ThemeProvider scheme="light"><DocumentUploadScreen /></ThemeProvider>)
        await act(async () => { await r.root.findByProps({ accessibilityLabel: 'Take photo of Trade Licence' }).props.onPress() })
        const capture = r.root.findByProps({ accessibilityLabel: 'Capture document' }).props.onPress
        let pending!: Promise<void>
        await act(async () => { pending = capture(); await capture() })
        expect(mockTakePhoto).toHaveBeenCalledTimes(1)
        expect(r.root.findByType(Modal).props.visible).toBe(true)
        expect(mockUploadOnboardingDocument).not.toHaveBeenCalled()
        await act(async () => { finish({ path: 'file:///tmp/credential.jpg' }); await pending })
        expect(mockUploadOnboardingDocument).toHaveBeenCalledTimes(1)
        expect(mockUploadOnboardingDocument).toHaveBeenCalledWith('TRADE_LICENCE',
          expect.objectContaining({ uri: 'file:///tmp/credential.jpg', type: 'image/jpeg' }))
        expect(r.root.findByType(Modal).props.visible).toBe(false)
      } finally {
        alert.mockRestore()
      }
    })

    it('offers another status check without discarding the last document state', async () => {
      mockAuthState = { ...mockAuthState, onboardingStatusFailed: true,
        uploadedDocuments: [{ doc_type: 'TRADE_LICENCE', status: 'UNDER_REVIEW' }] }
      const r = await render(<ThemeProvider scheme="light"><DocumentUploadScreen /></ThemeProvider>)
      expect(hasText(r, 'Under review')).toBe(true)
      expect(hasText(r, 'Try again')).toBe(true)
      expect(hasText(r, 'Couldn’t check your application')).toBe(true)
    })

    it('renders Under Review state and Check Status action when all documents are uploaded', async () => {
      mockAuthState = {
        ...mockAuthState,
        uploadedDocuments: [
          { doc_type: 'TRADE_LICENCE', status: 'PENDING' },
          { doc_type: 'PUBLIC_LIABILITY', status: 'VERIFIED' },
        ],
      }

      const r = await render(
        <ThemeProvider scheme="light">
          <DocumentUploadScreen />
        </ThemeProvider>,
      )

      expect(hasText(r, 'Step 3 of 3')).toBe(true)
      expect(hasText(r, 'Application Under Review')).toBe(true)
      expect(hasText(r, 'Under review')).toBe(true)
      expect(hasText(r, 'Verified')).toBe(true)
      expect(hasText(r, 'Check Status')).toBe(true)

      const checkStatusBtn = r.root
        .findAll((n) => n.props?.accessibilityRole === 'button')
        .find((n) => collectText(n.props.children).includes('Check Status'))
      await act(async () => {
        checkStatusBtn?.props.onPress()
      })
      expect(mockFetchOnboardingStatus).toHaveBeenCalled()
    })
  })
})
