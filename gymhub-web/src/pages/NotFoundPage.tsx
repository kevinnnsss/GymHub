import { Link } from 'react-router'
import { FileQuestion } from 'lucide-react'
import { buttonVariants } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'

interface NotFoundPageProps {
  title?: string
  description?: string
}

export function NotFoundPage({
  title = '404 — Không tìm thấy trang này',
  description = 'Đường dẫn bạn truy cập không tồn tại hoặc đã bị thay đổi.',
}: NotFoundPageProps) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <FileQuestion className="size-6" />
          </div>
          <CardTitle className="text-xl">{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{description}</p>
          <div className="flex justify-center gap-2">
            <Link to="/" className={buttonVariants({ variant: 'default', size: 'sm' })}>
              Về trang chủ
            </Link>
            <Link to="/lop-hoc" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Xem lịch lớp
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
