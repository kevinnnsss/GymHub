import { create } from 'zustand'
import type { User, UserRole } from '../model/auth.schema'

interface AuthState {
  user: User | null
  accessToken: string | null
  setSession: (user: User, accessToken: string) => void
  setAccessToken: (accessToken: string | null) => void
  logout: () => void
  loginAsDemoRole: (role: UserRole) => void
}

const DEMO_USERS: Record<UserRole, User> = {
  Member: {
    id: 'demo-member-1',
    fullName: 'Nguyễn Minh An',
    email: 'an.member@gymhub.vn',
    role: 'Member',
    bookingLockedUntil: null,
  },
  Trainer: {
    id: 'demo-trainer-1',
    fullName: 'HLV Trần Quốc Bình',
    email: 'binh.trainer@gymhub.vn',
    role: 'Trainer',
    bookingLockedUntil: null,
  },
  Admin: {
    id: 'demo-admin-1',
    fullName: 'Quản trị Lễ tân',
    email: 'admin@gymhub.vn',
    role: 'Admin',
    bookingLockedUntil: null,
  },
}

/**
 * Lưu Access Token trong RAM (Zustand), KHÔNG lưu localStorage để chống XSS.
 * Refresh Token do Backend quản lý qua HttpOnly Cookie.
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  setSession: (user, accessToken) => {
    sessionStorage.setItem('gymhub-restore-session', '1')
    set({ user, accessToken })
  },
  setAccessToken: (accessToken) => set({ accessToken }),
  logout: () => {
    sessionStorage.removeItem('gymhub-restore-session')
    set({ user: null, accessToken: null })
  },
  loginAsDemoRole: (role) =>
    set({
      user: DEMO_USERS[role],
      accessToken: `demo-token-${role.toLowerCase()}`,
    }),
}))

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'Admin':
      return '/admin/checkin'
    case 'Trainer':
      return '/trainer/schedule'
    case 'Member':
    default:
      return '/member'
  }
}
