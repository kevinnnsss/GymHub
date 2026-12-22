import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ClassDetailPage } from '@/pages/ClassDetailPage'
import { classesApi } from '../api/classes.api'
import { DEMO_CLASS_TYPES, INITIAL_DEMO_SESSIONS } from '../model/demo-schedule.data'

function renderDetail(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/lop-hoc/:slug" element={<ClassDetailPage />} />
          <Route path="/lop-hoc" element={<div>Danh sách lớp</div>} />
          <Route path="/login" element={<div>Trang đăng nhập</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ClassDetailPage (Mốc 2 · slug & 404)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('hiển thị chi tiết lớp và các buổi sắp diễn ra khi slug hợp lệ', async () => {
    vi.spyOn(classesApi, 'getClassTypeBySlug').mockResolvedValue(DEMO_CLASS_TYPES[0])
    vi.spyOn(classesApi, 'getSessions').mockResolvedValue({
      items: [INITIAL_DEMO_SESSIONS[0]],
      totalCount: 1,
    })

    renderDetail('/lop-hoc/yoga-co-ban')

    expect(await screen.findByText('Yoga Cơ Bản')).toBeInTheDocument()
    expect(screen.getByText('Các buổi tập sắp diễn ra')).toBeInTheDocument()
    expect(screen.getByText('Studio Yoga 1')).toBeInTheDocument()
  })

  it('hiển thị trang 404 khi nhập slug không tồn tại', async () => {
    vi.spyOn(classesApi, 'getClassTypeBySlug').mockResolvedValue(null)
    vi.spyOn(classesApi, 'getSessions').mockResolvedValue({ items: [], totalCount: 0 })

    renderDetail('/lop-hoc/slug-khong-ton-tai')

    expect(await screen.findByText(/404 — Không tìm thấy lớp học này/i)).toBeInTheDocument()
    expect(screen.getByText(/slug-khong-ton-tai/)).toBeInTheDocument()
  })
})
