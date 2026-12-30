import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AdminCheckInPage } from '@/pages/AdminCheckInPage'
import { AdminReportsPage } from '@/pages/AdminReportsPage'
import { MemberSchedulePage } from '@/pages/MemberSchedulePage'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { scan } from '../api'
import { reportsApi } from '@/features/reports/api/reports.api'
import { classesApi } from '@/features/classes/api/classes.api'
import { httpClient } from '@/shared/api/http-client'

vi.mock('../api', () => ({ issueQr: vi.fn(), scan: vi.fn() }))
vi.mock('@/features/reports/api/reports.api', () => ({
  reportsApi: {
    getAttendanceReport: vi.fn(),
    getNotificationLogs: vi.fn(),
    sendTestNotification: vi.fn(),
  },
}))
vi.mock('@/features/classes/api/classes.api', () => ({
  classesApi: {
    getSessions: vi.fn(),
  },
}))

const QR_TOKEN = 'CD'.repeat(32)
const SESSION_ID = '00000000-0000-0000-0000-000000000601'
const BINH_BOOKING_ID = '00000000-0000-0000-0000-00000000b102'

describe('Mốc 4 (Người B) · Kiểm tra tích hợp Lịch, Hàng chờ, Email và QR Check-in', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    useAuthStore.getState().logout()
  })

  it('sau khi lễ tân quét QR của Bình, cache báo cáo & lịch được làm mới, Bình chiếm chỗ CheckedIn và không gửi thêm email cho hàng chờ', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    vi.mocked(scan).mockResolvedValueOnce({
      memberName: 'Trần Thị Bình',
      bookingUpdated: true,
      className: 'Yoga Cơ Bản',
      checkedInAt: '2026-12-27T10:55:00Z',
      message: 'Đã ghi nhận vào cổng và điểm danh lớp.',
      alreadyCheckedIn: false,
    })

    // Trạng thái sau khi Bình quét QR: Booked=0, CheckedIn=1, Waitlisted=1 (Chi), FillRate=100%, Email log chỉ có 1 thư gửi Bình
    vi.mocked(reportsApi.getAttendanceReport).mockResolvedValue({
      totalSessions: 1,
      totalCapacity: 1,
      totalBooked: 0,
      totalWaitlisted: 1,
      totalCheckedIn: 1,
      totalNoShow: 0,
      overallFillRate: 100,
      items: [
        {
          classTypeId: 'ct-501',
          classType: 'Yoga Cơ Bản',
          classTypeSlug: 'yoga-co-ban',
          totalSessions: 1,
          totalCapacity: 1,
          booked: 0,
          waitlisted: 1,
          checkedIn: 1,
          noShow: 0,
          cancelled: 1,
          fillRate: 100,
        },
      ],
    })
    vi.mocked(reportsApi.getNotificationLogs).mockResolvedValue([
      {
        eventId: 'evt-binh-0001-aaaa-bbbb-ccccddddeeee',
        eventType: 'WaitlistPromoted',
        recipientEmail: 'binh.tran@gymhub.vn',
        recipientName: 'Trần Thị Bình',
        subject: '[GymHub] Bạn đã có chỗ lớp Yoga Cơ Bản (27/12 18:00)',
        bodyPreview: 'Bạn đã được tự động đôn từ hàng chờ sang trạng thái Booked...',
        transport: 'InMemory',
        sent: true,
        processedAt: '2026-12-27T09:00:00Z',
      },
    ])

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <AdminCheckInPage />
      </QueryClientProvider>,
    )

    const user = userEvent.setup()
    const input = screen.getByLabelText('Nhập mã thủ công')
    await user.click(input)
    await user.paste(QR_TOKEN)
    await user.click(screen.getByText('Xác nhận'))

    expect(await screen.findByText('Trần Thị Bình')).toBeInTheDocument()
    expect(screen.getByText('Yoga Cơ Bản')).toBeInTheDocument()

    // Đảm bảo sau khi check-in thành công, các cache lịch, hàng chờ & báo cáo đều được invalidate
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['sessions'] })
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['waitlist', 'me'] })
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin', 'reports', 'attendance'] })
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin', 'notifications'] })
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['my-bookings'] })
    })

    // Chuyển sang màn hình Báo cáo & Nhật ký Email Worker để đối chiếu sau khi quét QR
    rerender(
      <QueryClientProvider client={queryClient}>
        <AdminReportsPage />
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Yoga Cơ Bản')).toBeInTheDocument()
    expect(screen.getByText(/Booked: 0 · Checked-in: 1/)).toBeInTheDocument()
    expect(screen.getAllByText('100%').length).toBeGreaterThan(0)
    expect(screen.getByText('Trần Thị Bình')).toBeInTheDocument()
    expect(screen.getByText(/binh\.tran@gymhub\.vn/)).toBeInTheDocument()
    // Đúng 1 thông báo WaitlistPromoted (không phát thêm thông báo nào cho người đứng sau sau khi quét QR)
    expect(screen.getAllByText('WaitlistPromoted')).toHaveLength(1)
  })

  it('tài khoản Bình thấy trạng thái đã nhận chỗ (Booked) đúng mã booking và lịch vẫn đầy 1/1 sau khi được đôn từ hàng chờ', async () => {
    useAuthStore.setState({
      user: {
        id: '00000000-0000-0000-0000-000000000102',
        email: 'binh.tran@gymhub.vn',
        fullName: 'Trần Thị Bình',
        role: 'Member',
      },
      accessToken: 'test-token',
    })

    const futureStart = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString()
    const futureEnd = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString()

    vi.mocked(classesApi.getSessions).mockResolvedValue({
      items: [
        {
          id: SESSION_ID,
          classTypeId: 'ct-501',
          classTypeName: 'Yoga Cơ Bản',
          classTypeSlug: 'yoga-co-ban',
          trainerId: 'tr-401',
          trainerName: 'HLV Mai Hương',
          room: 'Phòng Studio A',
          startsAt: futureStart,
          endsAt: futureEnd,
          capacity: 1,
          bookedCount: 1,
          status: 'Scheduled',
          roster: null,
        },
      ],
      totalCount: 1,
    })

    vi.spyOn(httpClient, 'get').mockResolvedValue({
      data: [
        {
          bookingId: BINH_BOOKING_ID,
          sessionId: SESSION_ID,
          className: 'Yoga Cơ Bản',
          startsAt: futureStart,
          status: 'Booked',
        },
      ],
    } as never)

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <MemberSchedulePage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText(/Yoga Cơ Bản · Đã đặt/)).toBeInTheDocument()
    expect(screen.getByText(new RegExp(BINH_BOOKING_ID))).toBeInTheDocument()
    expect(screen.getByText(/Còn 0 chỗ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đã đăng ký' })).toBeDisabled()
  })
})
