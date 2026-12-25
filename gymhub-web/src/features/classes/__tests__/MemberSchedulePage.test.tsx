import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { MemberSchedulePage } from '@/pages/MemberSchedulePage'
import { httpClient } from '@/shared/api/http-client'
import { toApiError } from '@/shared/api/api-error'
import { classesApi } from '../api/classes.api'
import { INITIAL_DEMO_SESSIONS } from '../model/demo-schedule.data'

afterEach(() => vi.restoreAllMocks())

it('chỉ vào hàng chờ sau khi hội viên đồng ý và tải lại lịch sử sau khi rời hàng', async () => {
  const user = userEvent.setup()
  const session = { ...INITIAL_DEMO_SESSIONS[0], startsAt: '2099-01-01T10:00:00Z' }
  vi.spyOn(classesApi, 'getSessions').mockResolvedValue({ items: [session], totalCount: 1 })
  const item = { bookingId: 'b1', sessionId: session.id, className: session.classTypeName, startsAt: session.startsAt }
  const history = vi.spyOn(httpClient, 'get').mockResolvedValueOnce({ data: [] })
    .mockResolvedValueOnce({ data: [{ ...item, status: 'Waitlisted' }] })
    .mockResolvedValue({ data: [{ ...item, status: 'Cancelled' }] })
  const post = vi.spyOn(httpClient, 'post')
    .mockRejectedValueOnce(toApiError(409, { code: 'SESSION_FULL', detail: 'Buổi tập đã đủ chỗ.' }))
    .mockResolvedValueOnce({ data: { status: 'Waitlisted' } })
    .mockResolvedValueOnce({ data: { status: 'Cancelled' } })
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><MemberSchedulePage /></MemoryRouter>
  </QueryClientProvider>)
  await user.click(await screen.findByRole('button', { name: 'Đặt chỗ' }))
  expect(post).toHaveBeenCalledTimes(1)
  await user.click(await screen.findByRole('button', { name: 'Vào hàng chờ' }))
  expect(post).toHaveBeenNthCalledWith(2, '/api/sessions/' + session.id + '/bookings', { joinWaitlist: true })
  await user.click(await screen.findByRole('button', { name: 'Rời hàng chờ' }))
  expect(post).toHaveBeenLastCalledWith('/api/bookings/b1/cancel')
  expect(await screen.findByRole('heading', { name: /Đã huỷ/ })).toBeInTheDocument()
  expect(history).toHaveBeenCalledWith('/api/me/bookings')
})

