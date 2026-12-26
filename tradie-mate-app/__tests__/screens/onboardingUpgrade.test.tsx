import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { Screen, ThemeProvider } from '@tradiemate/ui-native'
import { TradeTypeScreen } from '../../src/screens/auth/TradeTypeScreen'
import { ABNScreen } from '../../src/screens/auth/ABNScreen'
import { DocumentUploadScreen } from '../../src/screens/onboarding/DocumentUploadScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

const mockLogout = jest.fn()
const mockSetUserProfile = jest.fn()
const mockUploadOnboardingDocument = jest.fn()
const mockFetchOnboardingStatus = jest.fn()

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
    it.each(['light', 'dark'] as const)(
      'renders Step 2 of 3, grouped sections, and accepts Terms of Service modal (%s)',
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

        // Open Terms of Service consent modal
        const tosRow = r.root
          .findAll((n) => n.props?.accessibilityRole === 'button')
          .find((n) => String(n.props.accessibilityLabel || '').includes('Terms of Service'))
        expect(tosRow).toBeDefined()
        expect(tosRow?.props.accessibilityState?.checked).toBe(false)

        await act(async () => {
          tosRow?.props.onPress()
        })

        expect(hasText(r, 'I Accept')).toBe(true)
        const acceptBtn = r.root
          .findAll((n) => n.props?.accessibilityRole === 'button')
          .find((n) => collectText(n.props.children).includes('I Accept'))
        await act(async () => {
          acceptBtn?.props.onPress()
        })

        const checkedTosRow = r.root
          .findAll((n) => n.props?.accessibilityRole === 'button')
          .find((n) => String(n.props.accessibilityLabel || '').includes('Terms of Service'))
        expect(checkedTosRow?.props.accessibilityState?.checked).toBe(true)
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
        expect(hasText(r, 'Scan Document')).toBe(true)

        // Must never expose raw enum strings to users
        expect(hasExactText(r, 'TRADE_LICENCE')).toBe(false)
        expect(hasExactText(r, 'PUBLIC_LIABILITY')).toBe(false)
        expect(hasExactText(r, 'MISSING')).toBe(false)
      },
    )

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
