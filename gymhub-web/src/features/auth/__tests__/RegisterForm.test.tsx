import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { RegisterForm } from '../components/RegisterForm'
import { useAuthStore } from '../store/auth.store'
import { authApi } from '../api/auth.api'

function renderRegisterForm() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterForm />} />
          <Route path="/member" element={<div>Khu vực Member</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('RegisterForm', () => {
  beforeEach(() => {
    useAuthStore.getState().logout()
    vi.restoreAllMocks()
  })

  it('báo lỗi khi mật khẩu nhập lại không khớp', async () => {
    const user = userEvent.setup()
    renderRegisterForm()

    await user.type(screen.getByLabelText(/họ và tên/i), 'Nguyễn Minh An')
    await user.type(screen.getByLabelText(/email/i), 'an@gymhub.vn')
    await user.type(screen.getByLabelText(/^mật khẩu$/i), '123456')
    await user.type(screen.getByLabelText(/nhập lại mật khẩu/i), '654321')
    await user.click(screen.getByRole('button', { name: /tạo tài khoản hội viên/i }))

    expect(await screen.findByText('Mật khẩu nhập lại không khớp.')).toBeInTheDocument()
  })

  it('gọi authApi.register thành công và chuyển sang /member', async () => {
    const user = userEvent.setup()
    const registerSpy = vi.spyOn(authApi, 'register').mockResolvedValue({
      accessToken: 'new-token-456',
      user: {
        id: 'u-2',
        fullName: 'Nguyễn Minh An',
        email: 'an@gymhub.vn',
        role: 'Member',
        bookingLockedUntil: null,
      },
    })

    renderRegisterForm()

    await user.type(screen.getByLabelText(/họ và tên/i), 'Nguyễn Minh An')
    await user.type(screen.getByLabelText(/email/i), 'an@gymhub.vn')
    await user.type(screen.getByLabelText(/^mật khẩu$/i), '123456')
    await user.type(screen.getByLabelText(/nhập lại mật khẩu/i), '123456')
    await user.click(screen.getByRole('button', { name: /tạo tài khoản hội viên/i }))

    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledWith({
        fullName: 'Nguyễn Minh An',
        email: 'an@gymhub.vn',
        password: '123456',
      })
    })
    expect(useAuthStore.getState().accessToken).toBe('new-token-456')
    expect(screen.getByText('Khu vực Member')).toBeInTheDocument()
  })
})
