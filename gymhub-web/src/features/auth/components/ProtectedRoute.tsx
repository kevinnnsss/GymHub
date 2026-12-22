import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { ShieldAlert } from 'lucide-react'
import { useAuthStore } from '../store/auth.store'
import type { UserRole } from '../model/auth.schema'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { buttonVariants } from '@/shared/ui/button'

interface ProtectedRouteProps {
  allowedRoles?: UserRole[]
  children: ReactNode
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const user = useAuthStore((s) => s.user)
  const location = useLocation()

  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${redirect}`} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <ShieldAlert className="size-6" />
            </div>
            <CardTitle className="text-xl">403 — Không có quyền truy cập</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Tài khoản vai trò <strong>{user.role}</strong> không được phép mở trang này.
            </p>
            <Link to="/" className={buttonVariants({ variant: 'outline' })}>
              Quay về trang chủ
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return <>{children}</>
}
