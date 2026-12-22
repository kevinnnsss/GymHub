import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { LayoutDashboard, LogIn } from 'lucide-react'
import { getDefaultRouteForRole, useAuthStore } from '@/features/auth/store/auth.store'
import { buttonVariants } from '@/shared/ui/button'
import { cn } from '@/shared/lib/utils'

export function PublicLayout() {
  const user = useAuthStore((s) => s.user)
  const { pathname } = useLocation()
  const isHome = pathname === '/'

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className={cn(
          'z-40 transition-colors',
          isHome
            ? 'absolute inset-x-0 top-0 border-b border-white/10 bg-gradient-to-b from-black/55 via-black/25 to-transparent'
            : 'sticky top-0 border-b bg-background/90 backdrop-blur',
        )}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <picture>
              {!isHome && (
                <source media="(min-width: 640px)" srcSet="/gymhub-teal-horizontal.png" />
              )}
              <img
                src="/gymhub-teal-round.png"
                alt="GymHub"
                className={cn('size-14', !isHome && 'sm:h-12 sm:w-36')}
              />
            </picture>
            {isHome && (
              <span className="hidden text-[10px] font-semibold tracking-widest text-white uppercase md:block">
                Cao Lãnh Studio
              </span>
            )}
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  'hidden rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors sm:block',
                  isHome
                    ? isActive
                      ? 'bg-white/15 text-white backdrop-blur-sm'
                      : 'text-white/80 hover:text-white'
                    : isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              Trang chủ
            </NavLink>
            <NavLink
              to="/lop-hoc"
              className={({ isActive }) =>
                cn(
                  'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                  isHome
                    ? isActive
                      ? 'bg-white/15 text-white backdrop-blur-sm'
                      : 'text-white/80 hover:text-white'
                    : isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              Lịch lớp
            </NavLink>
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <Link
                to={getDefaultRouteForRole(user.role)}
                className={cn(
                  buttonVariants({ size: 'sm' }),
                  isHome && 'rounded-full bg-white text-slate-900 hover:bg-white/90',
                )}
              >
                <LayoutDashboard className="size-4" />
                Khu {user.role}
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  aria-label="Đăng nhập"
                  className={cn(
                    buttonVariants({ variant: 'ghost', size: 'sm' }),
                    isHome && 'rounded-full text-white/90 hover:bg-white/15 hover:text-white',
                  )}
                >
                  <LogIn className="size-4" />
                  <span className="hidden sm:inline">Đăng nhập</span>
                </Link>
                <Link
                  to="/register"
                  className={cn(
                    buttonVariants({ size: 'sm' }),
                    isHome && 'rounded-full bg-lime-400 px-4 font-semibold text-slate-950 hover:bg-lime-300',
                  )}
                >
                  Đăng ký tập
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main
        className={cn(
          'w-full flex-1',
          !isHome && 'mx-auto max-w-6xl px-4 py-8 sm:px-6',
        )}
      >
        <Outlet />
      </main>

      <footer className="border-t bg-card py-6 text-center text-xs text-muted-foreground">
        GymHub · Đồ án 3 môn (IN4211 · IN4533 · IN4529) — Trường ĐH Đồng Tháp
      </footer>
    </div>
  )
}
