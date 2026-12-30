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
  // jsdom does not implement the native modal dialog methods.
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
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
  expect(post).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Xác nhận' }))
  expect(post).toHaveBeenCalledTimes(1)
  await user.click(await screen.findByRole('button', { name: 'Vào hàng chờ' }))
  await user.click(screen.getByRole('button', { name: 'Xác nhận' }))
  expect(post).toHaveBeenNthCalledWith(2, '/api/sessions/' + session.id + '/bookings', { joinWaitlist: true })
  await user.click(screen.getByRole('button', { name: 'Lịch đặt của tôi' }))
  await user.click(await screen.findByRole('button', { name: 'Rời hàng chờ' }))
  await user.click(screen.getByRole('button', { name: 'Xác nhận' }))
  expect(post).toHaveBeenLastCalledWith('/api/bookings/b1/cancel')
  expect((await screen.findAllByText('Đã huỷ')).length).toBeGreaterThan(0)
  expect(history).toHaveBeenCalledWith('/api/me/bookings')
})


it('mở theo tuần, chọn tháng nhuận qua bộ đổi năm và giữ ngày khi đổi chế độ', async () => {
  const user = userEvent.setup()
  const session = { ...INITIAL_DEMO_SESSIONS[0], startsAt: '2095-12-31T10:00:00Z' }
  vi.spyOn(classesApi, 'getSessions').mockResolvedValue({ items: [session], totalCount: 1 })
  vi.spyOn(httpClient, 'get').mockResolvedValue({ data: [] })
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><MemberSchedulePage /></MemoryRouter>
  </QueryClientProvider>)
  const dateOptions = { timeZone: 'UTC', day: '2-digit', month: '2-digit' } as const
  await user.click(await screen.findByRole('button', { name: 'Chọn tháng · 12/2095' }))
  expect(screen.getByRole('button', { name: 'Tuần' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getAllByRole('button', { name: /^Tháng \d+$/ })).toHaveLength(12)
  await user.click(screen.getByRole('button', { name: 'Năm sau' }))
  await user.click(screen.getByRole('button', { name: 'Tháng 2' }))
  expect(screen.getByRole('button', { name: new Date(Date.UTC(2096, 1, 29)).toLocaleDateString('vi-VN', dateOptions) })).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Tháng' }))
  expect(screen.getByRole('button', { name: new Date(Date.UTC(2096, 1, 1)).toLocaleDateString('vi-VN', dateOptions) })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Tuần' }))
  expect(screen.getByRole('button', { name: new Date(Date.UTC(2096, 1, 29)).toLocaleDateString('vi-VN', dateOptions) })).toHaveAttribute('aria-pressed', 'true')
})
