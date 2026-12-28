import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AlertCircle, LogIn } from 'lucide-react'
import { loginSchema, type LoginFormValues, type UserRole } from '../model/auth.schema'
import { useLogin } from '../hooks/use-auth'
import { getDefaultRouteForRole, useAuthStore } from '../store/auth.store'
import { ApiError } from '@/shared/api/api-error'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Alert } from '@/shared/ui/alert'

export function LoginForm() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const loginMutation = useLogin()
  const loginAsDemoRole = useAuthStore((s) => s.loginAsDemoRole)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const redirectTo = searchParams.get('redirect')

  const onSubmit = async (values: LoginFormValues) => {
    try {
      const res = await loginMutation.mutateAsync(values)
      const defaultRoute = getDefaultRouteForRole(res.user.role)
      let target = defaultRoute
      if (redirectTo?.startsWith('/')) {
        const url = new URL(redirectTo, window.location.origin)
        const section = url.pathname.split('/')[1]?.toLowerCase()
        const allowed = !['member', 'trainer', 'admin'].includes(section)
          || section === res.user.role.toLowerCase()
        if (url.origin === window.location.origin && allowed) {
          target = url.pathname + url.search + url.hash
        }
      }
      navigate(target, { replace: true })
    } catch {
      // Lỗi đã được lưu trong loginMutation.error
    }
  }

  const handleDemoLogin = (role: UserRole) => {
    loginAsDemoRole(role)
    navigate(getDefaultRouteForRole(role), { replace: true })
  }

  const serverError =
    loginMutation.error instanceof ApiError
      ? loginMutation.error.message
      : loginMutation.error
        ? 'Đăng nhập thất bại. Vui lòng thử lại.'
        : null

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <div>{serverError}</div>
          </Alert>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            placeholder="an.member@gymhub.vn"
            autoComplete="email"
            {...register('email')}
          />
          {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Mật khẩu</Label>
          <Input
            id="password"
            type="password"
            placeholder="••••••••"
            autoComplete="current-password"
            {...register('password')}
          />
          {errors.password && (
            <p className="text-xs text-destructive">{errors.password.message}</p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full"
          disabled={isSubmitting || loginMutation.isPending}
        >
          <LogIn className="size-4" />
          {loginMutation.isPending ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </Button>
      </form>

      <div className="space-y-2.5 border-t pt-4">
        <p className="text-center text-xs font-medium text-muted-foreground">
          Chưa chạy Backend? Xem nhanh giao diện 3 vai trò (Demo):
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => handleDemoLogin('Member')}>
            Member
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => handleDemoLogin('Trainer')}>
            Trainer
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => handleDemoLogin('Admin')}>
            Admin
          </Button>
        </div>
      </div>

      <p className="text-center text-sm text-muted-foreground">
        Chưa có tài khoản?{' '}
        <Link to="/register" className="font-semibold text-primary hover:underline">
          Đăng ký hội viên
        </Link>
      </p>
    </div>
  )
}
