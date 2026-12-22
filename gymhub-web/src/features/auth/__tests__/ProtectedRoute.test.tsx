import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ProtectedRoute } from '../components/ProtectedRoute'
import { useAuthStore } from '../store/auth.store'

function renderWithRouter(initialPath: string, allowedRoles?: Array<'Member' | 'Trainer' | 'Admin'>) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>Trang đăng nhập</div>} />
        <Route
          path="/admin/checkin"
          element={
            <ProtectedRoute allowedRoles={allowedRoles}>
              <div>Nội dung được bảo vệ</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    useAuthStore.getState().logout()
  })

  it('chuyển hướng về /login khi chưa đăng nhập', () => {
    renderWithRouter('/admin/checkin', ['Admin'])
    expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument()
  })

  it('hiển thị 403 khi đăng nhập sai vai trò', () => {
    useAuthStore.getState().loginAsDemoRole('Member')
    renderWithRouter('/admin/checkin', ['Admin'])
    expect(screen.getByText(/403 — Không có quyền truy cập/i)).toBeInTheDocument()
    expect(screen.getByText('Member')).toBeInTheDocument()
  })

  it('hiển thị nội dung khi đúng vai trò được phép', () => {
    useAuthStore.getState().loginAsDemoRole('Admin')
    renderWithRouter('/admin/checkin', ['Admin'])
    expect(screen.getByText('Nội dung được bảo vệ')).toBeInTheDocument()
  })
})
