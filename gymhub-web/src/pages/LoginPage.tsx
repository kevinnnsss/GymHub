import { LoginForm } from '@/features/auth/components/LoginForm'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'

export function LoginPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center py-6">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <img src="/gymhub-teal-round.png" alt="GymHub" className="mx-auto mb-2 size-20" />
          <CardTitle className="text-xl">Đăng nhập GymHub</CardTitle>
          <CardDescription>
            Sử dụng tài khoản Member, Trainer hoặc Admin để tiếp tục.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </div>
  )
}
