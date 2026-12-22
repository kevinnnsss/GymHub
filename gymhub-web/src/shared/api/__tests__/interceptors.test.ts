import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AxiosAdapter, AxiosResponse } from 'axios'
import { httpClient } from '../http-client'
import { setupInterceptors } from '../interceptors'

function okResponse(config: Parameters<AxiosAdapter>[0], data: unknown): AxiosResponse {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  }
}

describe('setupInterceptors', () => {
  let eject: () => void
  let originalAdapter: typeof httpClient.defaults.adapter

  beforeEach(() => {
    originalAdapter = httpClient.defaults.adapter
  })

  afterEach(() => {
    eject?.()
    httpClient.defaults.adapter = originalAdapter
    vi.restoreAllMocks()
  })

  it('gắn Bearer token vào header và refresh đúng 1 lần khi 2 request cùng gặp 401', async () => {
    let token: string | null = 'expired-token'
    const onLogout = vi.fn()
    let refreshCount = 0

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/api/auth/refresh') {
        refreshCount += 1
        return okResponse(config, { accessToken: 'fresh-token' })
      }
      if (config.headers?.Authorization === 'Bearer fresh-token') {
        return okResponse(config, { ok: true, url: config.url })
      }
      throw {
        isAxiosError: true,
        config,
        response: { status: 401, data: { message: 'Unauthorized' } },
      }
    }

    eject = setupInterceptors({
      getAccessToken: () => token,
      setAccessToken: (next) => {
        token = next
      },
      onLogout,
    })

    const [r1, r2] = await Promise.all([
      httpClient.get('/api/me/bookings'),
      httpClient.get('/api/me/memberships'),
    ])

    expect(refreshCount).toBe(1)
    expect(token).toBe('fresh-token')
    expect(onLogout).not.toHaveBeenCalled()
    expect(r1.data).toEqual({ ok: true, url: '/api/me/bookings' })
    expect(r2.data).toEqual({ ok: true, url: '/api/me/memberships' })
  })

  it('gọi onLogout khi refresh token thất bại', async () => {
    let token: string | null = 'expired-token'
    const onLogout = vi.fn()

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/api/auth/refresh') {
        throw {
          isAxiosError: true,
          config,
          response: { status: 401, data: { message: 'Refresh expired' } },
        }
      }
      throw {
        isAxiosError: true,
        config,
        response: { status: 401, data: { message: 'Unauthorized' } },
      }
    }

    eject = setupInterceptors({
      getAccessToken: () => token,
      setAccessToken: (next) => {
        token = next
      },
      onLogout,
    })

    await expect(httpClient.get('/api/me/bookings')).rejects.toMatchObject({ status: 401 })
    expect(onLogout).toHaveBeenCalledTimes(1)
  })
})
