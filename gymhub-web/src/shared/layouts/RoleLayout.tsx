import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import {
  BarChart3,
  Calendar,
  CreditCard,
  Home,
  LogOut,
  Menu,
  QrCode,
  ScanLine,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { UserRole } from '@/features/auth/model/auth.schema'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { Button } from '@/shared/ui/button'
import { Badge } from '@/shared/ui/badge'
import { cn } from '@/shared/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const ROLE_NAV: Record<UserRole, { title: string; items: NavItem[] }> = {
  Member: {
    title: 'Khu Hội viên',
    items: [
      { to: '/member', label: 'Tổng quan', icon: Home, end: true },
      { to: '/member/schedule', label: 'Lịch lớp & Đặt chỗ', icon: Calendar },
      { to: '/member/qr', label: 'QR vào cổng (60s)', icon: QrCode },
      { to: '/member/memberships', label: 'Gói tập & Lịch sử', icon: CreditCard },
    ],
  },
  Trainer: {
    title: 'Khu Huấn luyện viên',
    items: [{ to: '/trainer/schedule', label: 'Lịch dạy & Điểm danh', icon: Users }],
  },
  Admin: {
    title: 'Quản trị & Lễ tân',
    items: [
      { to: '/admin/checkin', label: 'Quét QR Check-in', icon: ScanLine },
      { to: '/admin/payments', label: 'Xác nhận thanh toán', icon: CreditCard },
      { to: '/admin/sessions', label: 'Quản lý lịch buổi lớp', icon: Calendar },
      { to: '/admin/reports', label: 'Báo cáo lấp đầy', icon: BarChart3 },
    ],
  },
}

interface RoleLayoutProps {
  role: UserRole
}

export function RoleLayout({ role }: RoleLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()
  const config = ROLE_NAV[role]

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen bg-background">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-card transition-transform lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b px-5">
          <Link to="/">
            <img src="/gymhub-teal-horizontal.png" alt="GymHub" className="h-12 w-36" />
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Đóng menu"
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="px-4 pt-4 pb-2">
          <Badge variant="secondary" className="uppercase tracking-wider">
            {config.title}
          </Badge>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {config.items.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )
                }
              >
                <Icon className="size-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="border-t p-4">
          <div className="mb-3 truncate">
            <p className="truncate text-sm font-semibold">{user?.fullName ?? 'Người dùng'}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
          </div>
          <Button variant="outline" size="sm" className="w-full" onClick={handleLogout}>
            <LogOut className="size-4" />
            Đăng xuất
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur lg:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Mở menu"
          >
            <Menu className="size-5" />
          </Button>
          <span className="text-sm font-semibold text-muted-foreground">{config.title}</span>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/lop-hoc" className="text-xs font-medium text-primary hover:underline">
              Xem lịch công khai
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
