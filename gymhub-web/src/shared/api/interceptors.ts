import type { AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios'
import { httpClient } from './http-client'
import { normalizeAxiosError } from './api-error'

interface InterceptorOptions {
  getAccessToken: () => string | null
  setAccessToken: (token: string | null) => void
  onLogout: () => void
}

interface RetryableRequestConfig extends AxiosRequestConfig {
  _retry?: boolean
}

let refreshPromise: Promise<string | null> | null = null

async function requestNewAccessToken(): Promise<string | null> {
  try {
    const res = await httpClient.post<{ accessToken?: string }>('/api/auth/refresh')
    return res.data?.accessToken ?? null
  } catch {
    return null
  }
}

/**
 * Cài đặt interceptor cho httpClient:
 * - Gắn Bearer token vào mọi request
 * - Tự động gọi /api/auth/refresh ĐÚNG 1 LẦN khi gặp 401 (hàng đợi cho các request song song)
 * - Chuẩn hoá toàn bộ lỗi về ApiError
 */
export function setupInterceptors(options: InterceptorOptions): () => void {
  const reqId = httpClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const token = options.getAccessToken()
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  })

  const resId = httpClient.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalConfig = error?.config as RetryableRequestConfig | undefined
      const status = error?.response?.status
      const url = originalConfig?.url ?? ''
      const isAuthEndpoint = url.includes('/api/auth/')

      if (status === 401 && originalConfig && !originalConfig._retry && !isAuthEndpoint) {
        originalConfig._retry = true

        if (!refreshPromise) {
          refreshPromise = requestNewAccessToken().finally(() => {
            refreshPromise = null
          })
        }

        const newToken = await refreshPromise
        if (newToken) {
          options.setAccessToken(newToken)
          originalConfig.headers = {
            ...originalConfig.headers,
            Authorization: `Bearer ${newToken}`,
          }
          return httpClient.request(originalConfig)
        }

        options.onLogout()
      }

      return Promise.reject(normalizeAxiosError(error))
    },
  )

  return () => {
    httpClient.interceptors.request.eject(reqId)
    httpClient.interceptors.response.eject(resId)
  }
}
