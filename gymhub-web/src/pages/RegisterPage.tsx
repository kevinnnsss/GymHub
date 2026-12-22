import { RegisterForm } from '@/features/auth/components/RegisterForm'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'

export function RegisterPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center py-6">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <img src="/gymhub-teal-round.png" alt="GymHub" className="mx-auto mb-2 size-20" />
          <CardTitle className="text-xl">Đăng ký hội viên</CardTitle>
          <CardDescription>
            Tạo tài khoản mới để mua gói tập, đặt lớp và dùng QR check-in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RegisterForm />
        </CardContent>
      </Card>
    </div>
  )
}
