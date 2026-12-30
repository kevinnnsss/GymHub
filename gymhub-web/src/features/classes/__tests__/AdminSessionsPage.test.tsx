import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AdminSessionsPage } from '@/pages/AdminSessionsPage'
import { classesApi, resetDemoSessionsStore } from '../api/classes.api'
import { ApiError } from '@/shared/api/api-error'
import { DEMO_CLASS_TYPES, DEMO_TRAINERS, INITIAL_DEMO_SESSIONS } from '../model/demo-schedule.data'

function renderAdminSessions() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminSessionsPage />
    </QueryClientProvider>,
  )
}

describe('AdminSessionsPage (Mốc 2 · Quản lý buổi lớp & QT3)', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
    resetDemoSessionsStore()
    vi.restoreAllMocks()
    vi.spyOn(classesApi, 'getClassTypes').mockResolvedValue(DEMO_CLASS_TYPES)
    vi.spyOn(classesApi, 'getTrainers').mockResolvedValue(DEMO_TRAINERS)
    vi.spyOn(classesApi, 'getSessions').mockResolvedValue({
      items: INITIAL_DEMO_SESSIONS,
      totalCount: INITIAL_DEMO_SESSIONS.length,
    })
  })

  it('báo lỗi khi thời gian kết thúc không sau thời gian bắt đầu', async () => {
    const user = userEvent.setup()
    renderAdminSessions()
    await user.click(await screen.findByRole('button', { name: /tạo buổi lớp/i }))

    const endsAtInput = await screen.findByLabelText(/kết thúc/i)
    await user.clear(endsAtInput)
    await user.type(endsAtInput, '2000-01-01T00:00')
    await user.click(screen.getByRole('button', { name: /lưu buổi lớp/i }))

    expect(
      await screen.findByText('Thời gian kết thúc phải sau thời gian bắt đầu.'),
    ).toBeInTheDocument()
  })

  it('hiển thị rõ lỗi 409 khi xếp cùng 1 HLV dạy 2 buổi trùng giờ (QT3)', async () => {
    const user = userEvent.setup()
    vi.spyOn(classesApi, 'createAdminSession').mockRejectedValue(
      new ApiError('HLV đã có lịch dạy "Yoga Cơ Bản" bị trùng giờ (QT3).', {
        status: 409,
        code: 'CONFLICT',
      }),
    )

    renderAdminSessions()
    await user.click(await screen.findByRole('button', { name: /tạo buổi lớp/i }))

    await user.click(await screen.findByRole('button', { name: /lưu buổi lớp/i }))

    expect(
      await screen.findByText(/HLV đã có lịch dạy "Yoga Cơ Bản" bị trùng giờ \(QT3\)/i),
    ).toBeInTheDocument()
  })
})
