import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { LoginForm } from '../components/LoginForm'
import { useAuthStore } from '../store/auth.store'
import { authApi } from '../api/auth.api'

function renderLoginForm(initialEntry = '/login') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/member" element={<div>Khu vực Member</div>} />
          <Route path="/trainer/schedule" element={<div>Khu vực Trainer</div>} />
          <Route path="/admin/checkin" element={<div>Khu vực Admin</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('LoginForm', () => {
  beforeEach(() => {
    useAuthStore.getState().logout()
    vi.restoreAllMocks()
  })

  it('hiển thị lỗi validate khi email sai định dạng hoặc mật khẩu quá ngắn', async () => {
    const user = userEvent.setup()
    renderLoginForm()

    await user.type(screen.getByLabelText(/email/i), 'khong-hop-le')
    await user.type(screen.getByLabelText(/mật khẩu/i), '123')
    await user.click(screen.getByRole('button', { name: /đăng nhập/i }))

    expect(await screen.findByText('Email không đúng định dạng.')).toBeInTheDocument()
    expect(screen.getByText('Mật khẩu tối thiểu 6 ký tự.')).toBeInTheDocument()
  })

  it('đăng nhập demo theo vai trò và điều hướng đúng route', async () => {
    const user = userEvent.setup()
    renderLoginForm()

    await user.click(screen.getByRole('button', { name: 'Trainer' }))

    expect(useAuthStore.getState().user?.role).toBe('Trainer')
    expect(screen.getByText('Khu vực Trainer')).toBeInTheDocument()
  })

  it('gọi authApi.login khi dữ liệu hợp lệ, lưu session và chuyển hướng', async () => {
    const user = userEvent.setup()
    const loginSpy = vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'jwt-token-123',
      user: {
        id: 'u-1',
        fullName: 'Nguyễn Minh An',
        email: 'an@gymhub.vn',
        role: 'Member',
        bookingLockedUntil: null,
      },
    })

    renderLoginForm()

    await user.type(screen.getByLabelText(/email/i), 'an@gymhub.vn')
    await user.type(screen.getByLabelText(/mật khẩu/i), '123456')
    await user.click(screen.getByRole('button', { name: /đăng nhập/i }))

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({ email: 'an@gymhub.vn', password: '123456' })
    })
    expect(useAuthStore.getState().accessToken).toBe('jwt-token-123')
    expect(screen.getByText('Khu vực Member')).toBeInTheDocument()
  })
})
