import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AdminPaymentsPage } from '@/pages/AdminPaymentsPage'
import { membershipsApi, resetDemoMembershipsStore } from '../api/memberships.api'
import {
  INITIAL_DEMO_MEMBERSHIPS,
  INITIAL_DEMO_PLANS,
} from '../model/demo-memberships.data'
import { ApiError } from '@/shared/api/api-error'

function renderAdminPayments() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminPaymentsPage />
    </QueryClientProvider>,
  )
}

describe('AdminPaymentsPage (Mốc 2 · Admin tạo loại gói & xác nhận thu tiền)', () => {
  beforeEach(() => {
    resetDemoMembershipsStore()
    vi.restoreAllMocks()
    vi.spyOn(membershipsApi, 'getPlans').mockResolvedValue(INITIAL_DEMO_PLANS)
    vi.spyOn(membershipsApi, 'getAdminMemberships').mockResolvedValue(INITIAL_DEMO_MEMBERSHIPS)
  })

  it('xác nhận thu tiền chuyển gói từ PendingPayment sang Active không cần F5', async () => {
    const user = userEvent.setup()
    const pendingItem = INITIAL_DEMO_MEMBERSHIPS[0]
    const confirmSpy = vi.spyOn(membershipsApi, 'confirmPayment').mockResolvedValue({
      ...pendingItem,
      status: 'Active',
      startDate: '2026-12-23',
      endDate: '2027-01-21',
    })

    renderAdminPayments()

    const confirmBtn = await screen.findByRole('button', { name: /xác nhận đã thu/i })
    await user.click(confirmBtn)

    expect(confirmSpy).toHaveBeenCalledWith(pendingItem.id)
    expect(
      await screen.findByText(/Đã xác nhận thu tiền cho Lê Minh Chi.*chuyển sang Active/i),
    ).toBeInTheDocument()
  })

  it('hiển thị rõ lỗi 409 khi tạo loại gói trùng tên đã có', async () => {
    const user = userEvent.setup()
    vi.spyOn(membershipsApi, 'createPlan').mockRejectedValue(
      new ApiError("Loại gói tập 'Gói 1 Tháng Cơ Bản' đã tồn tại.", {
        status: 409,
        code: 'CONFLICT',
      }),
    )

    renderAdminPayments()

    const nameInput = await screen.findByLabelText(/tên loại gói/i)
    await user.type(nameInput, 'Gói 1 Tháng Cơ Bản')
    await user.click(screen.getByRole('button', { name: /tạo loại gói/i }))

    expect(
      await screen.findByText(/Loại gói tập 'Gói 1 Tháng Cơ Bản' đã tồn tại/i),
    ).toBeInTheDocument()
  })
})
