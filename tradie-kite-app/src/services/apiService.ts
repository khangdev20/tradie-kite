import axios, { AxiosInstance, type AxiosResponse } from 'axios'
import { TokenStorage } from './tokenStorage'
import { AppConfig } from '../constants/config'
import type { useAuthStore as useAuthStoreType } from '../store/auth.store'

declare var require: any

const api: AxiosInstance = axios.create({
  baseURL: AppConfig.apiUrl,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

const publicPaths = new Set([
  '/auth/otp/send',
  '/auth/otp/verify',
  '/auth/social',
  '/auth/email/login',
  '/auth/email/register',
  '/auth/email/forgot-password',
  '/auth/email/reset-password',
  '/onboarding/abn/validate',
])

function needsSession(url?: string) {
  const path = url?.split('?')[0]
  return !!path?.startsWith('/') && !path.startsWith('//') && !publicPaths.has(path) &&
    !path.startsWith('/public/') && !path.startsWith('/track/')
}

export class ApiError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string, readonly retryAfter?: number) {
    super(message)
    this.name = 'ApiError'
  }
}

const jobRequest = (url?: string) => /^\/(jobs|notifications|sync)(?:[/?]|$)/.test(url ?? '')
const requestProfile = () => {
  const accountId = TokenStorage.getTradieId()
  const active = accountId && TokenStorage.getProfileContext(accountId)?.activeProfile
  return active ? `${accountId}:${active.orgId}:${active.id}` : ''
}
const profiles = new WeakMap<object, string>()

api.interceptors.request.use((config) => {
  if (jobRequest(config.url)) profiles.set(config, requestProfile())
  if (needsSession(config.url) && !config.headers.get('Authorization')) {
    const token = TokenStorage.getAccessToken()
    if (token) config.headers.set('Authorization', `Bearer ${token}`)
  }
  return config
})

function refreshChangedProfile(response: AxiosResponse, writePaused = false) {
  const url = response.config.url
  const token = TokenStorage.getAccessToken()
  if (!url || response.headers['x-profile-changed'] !== '1' || !needsSession(url) ||
      url.split('?')[0] === '/auth/me' || !token ||
      response.config?.headers?.get('Authorization') !== `Bearer ${token}`) return
  const { useAuthStore } = require('../store/auth.store') as { useAuthStore: typeof useAuthStoreType }
  useAuthStore.getState().refreshProfileContext(writePaused ? 'writePaused' : 'changed')
}

api.interceptors.response.use(
  (response) => {
    refreshChangedProfile(response)
    const { url, headers } = response.config
    if (jobRequest(url) &&
        (profiles.get(response.config) !== requestProfile() || response.headers['x-profile-changed'] === '1' ||
          headers.get('Authorization') !== `Bearer ${TokenStorage.getAccessToken()}`)) {
      throw new ApiError('Review your active profile.', 409, 'PROFILE_ENDED')
    }
    return response.data
  },
  async (error) => {
    const status = error.response?.status
    const data = error.response?.data
    const code = data?.code ?? data?.error?.code
    const sentAuthorization = error.config?.headers?.get('Authorization')
    const token = TokenStorage.getAccessToken()
    if (error.response) refreshChangedProfile(error.response, status === 409 && code === 'PROFILE_ENDED')
    if (((status === 401 && code === 'UNAUTHORIZED') || code === 'ACCOUNT_INACTIVE') && token && needsSession(error.config?.url) &&
        sentAuthorization === `Bearer ${token}`) {
      const { useAuthStore } = require('../store/auth.store') as { useAuthStore: typeof useAuthStoreType }
      await useAuthStore.getState().expireSession(token)
    }

    const rawRetryAfter = Number(error.response?.headers?.['retry-after'])
    const retryAfter = Number.isFinite(rawRetryAfter) && rawRetryAfter > 0 ? rawRetryAfter : undefined
    const message = (typeof data?.error === 'string' ? data.error : data?.error?.message) ??
      data?.message ?? error.message ?? 'Request failed'
    throw new ApiError(message, status, code, retryAfter)
  },
)

export default api
