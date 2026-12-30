import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import {
  BarChart3,
  Calendar,
  CreditCard,
  Store,
  Home,
  LogOut,
  Menu,
  QrCode,
  ScanLine,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { UserRole } from '@/features/auth/model/auth.schema'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { Button } from '@/shared/ui/button'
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
      { to: '/admin/plans', label: 'Danh mục gói tập', icon: Store },
      { to: '/admin/sessions', label: 'Quản lý lịch buổi lớp', icon: Calendar },
      { to: '/admin/trainers', label: 'Huấn luyện viên', icon: Users },
      { to: '/admin/accounts', label: 'Quản lý tài khoản', icon: ShieldCheck },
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

  const displayName = user?.fullName?.trim() || { Admin: 'Quản trị viên', Trainer: 'Huấn luyện viên', Member: 'Hội viên' }[role]
  const initials = displayName.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toLocaleUpperCase('vi')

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
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-card transition-transform lg:sticky lg:top-0 lg:h-dvh lg:shrink-0 lg:self-start lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b px-5">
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

        <p className="shrink-0 px-5 pt-4 pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {config.title}
        </p>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2">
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

        <div className="m-3 shrink-0 rounded-xl bg-primary/10 p-3">
          <div className="flex items-center gap-3 border-b border-primary/20 pb-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold" title={displayName}>{displayName}</p>
              <p className="truncate text-xs text-muted-foreground" title={user?.email}>{user?.email}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="mt-1 w-full justify-start hover:bg-primary/10" onClick={handleLogout}>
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
