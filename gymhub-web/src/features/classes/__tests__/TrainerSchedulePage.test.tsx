import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TrainerSchedulePage } from '@/pages/TrainerSchedulePage'
import { classesApi, resetDemoSessionsStore } from '../api/classes.api'
import { INITIAL_DEMO_SESSIONS } from '../model/demo-schedule.data'

function renderTrainerSchedule() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <TrainerSchedulePage />
    </QueryClientProvider>,
  )
}

describe('TrainerSchedulePage (Mốc 2 · Lịch dạy HLV)', () => {
  beforeEach(() => {
    resetDemoSessionsStore()
    vi.restoreAllMocks()
  })

  it('hiển thị danh sách học viên và chốt buổi học thành công', async () => {
    const user = userEvent.setup()
    const session = structuredClone(INITIAL_DEMO_SESSIONS[0])
    const completed = {
      ...session,
      status: 'Completed' as const,
      roster: session.roster?.map((r) =>
        r.status === 'Booked' ? { ...r, status: 'NoShow' as const } : r,
      ),
    }

    const getSpy = vi.spyOn(classesApi, 'getSessions')
    getSpy.mockResolvedValueOnce({ items: [session], totalCount: 1 })
    getSpy.mockResolvedValueOnce({ items: [completed], totalCount: 1 })
    vi.spyOn(classesApi, 'completeTrainerSession').mockResolvedValue(completed)

    renderTrainerSchedule()

    expect(await screen.findByText('Nguyễn Minh An')).toBeInTheDocument()
    expect(screen.getByText('Trần Phước Sang')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /chốt buổi học/i }))

    expect(await screen.findByText(/Đã chốt buổi "Yoga Cơ Bản"/i)).toBeInTheDocument()
    expect(await screen.findAllByText('Vắng mặt (NoShow)')).toHaveLength(2)
    expect(screen.getByText('Đã điểm danh')).toBeInTheDocument()
  })
})
