import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AdminCheckInPage } from '@/pages/AdminCheckInPage'
import { MemberQrPage } from '@/pages/MemberQrPage'
import { ApiError } from '@/shared/api/api-error'
import { issueQr, scan } from '../api'

vi.mock('../api', () => ({ issueQr: vi.fn(), scan: vi.fn() }))
vi.mock('@/features/memberships/hooks/use-memberships', () => ({ useMyMemberships: () => ({ data: [] }) }))
afterEach(() => { cleanup(); vi.resetAllMocks() })
const token = 'AB'.repeat(32)
function mount(member = false) {
  return render(<QueryClientProvider client={new QueryClient()}>
    {member ? <MemberQrPage /> : <AdminCheckInPage />}
  </QueryClientProvider>)
}

it('hiển thị mã và gọi lại API khi làm mới', async () => {
  vi.mocked(issueQr).mockResolvedValue({ token, expiresAt: new Date(Date.now() + 60000).toISOString() })
  mount(true)
  await screen.findByText('Mã QR cá nhân')
  await userEvent.click(screen.getByText('Làm mới mã'))
  await waitFor(() => expect(issueQr).toHaveBeenCalledTimes(2))
})

it('từ chối mã sai định dạng trước khi gọi API', async () => {
  mount()
  await userEvent.type(screen.getByLabelText('Nhập mã thủ công'), 'abc{enter}')
  expect(screen.getByText(/Mã không đúng/)).toBeInTheDocument()
  expect(scan).not.toHaveBeenCalled()
})

it('phân biệt vào cổng với mã đã dùng', async () => {
  vi.mocked(scan).mockResolvedValueOnce({ memberName: 'An', alreadyCheckedIn: false,
    bookingUpdated: false, className: null, message: 'Vào cổng', checkedInAt: new Date().toISOString() })
    .mockRejectedValueOnce(new ApiError('Gone', { status: 410 }))
  mount()
  const user = userEvent.setup()
  const input = screen.getByLabelText('Nhập mã thủ công')
  await user.click(input)
  await user.paste(token)
  await user.click(screen.getByText('Xác nhận'))
  expect(await screen.findByText('Tập tự do')).toBeInTheDocument()
  await user.click(input)
  await user.paste(token)
  await user.click(screen.getByText('Xác nhận'))
  expect(await screen.findByText(/Mã QR đã hết hạn/)).toBeInTheDocument()
  expect(screen.queryByText('An')).toBeNull()
})
