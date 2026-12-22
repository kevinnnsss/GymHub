import { Link, useParams } from 'react-router'
import { ArrowLeft, Calendar, Clock, UserCheck, Users } from 'lucide-react'
import { SAMPLE_CLASS_TYPES } from '@/features/classes/model/class-type.data'
import { NotFoundPage } from './NotFoundPage'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { Badge } from '@/shared/ui/badge'
import { buttonVariants } from '@/shared/ui/button'

export function ClassDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const classType = SAMPLE_CLASS_TYPES.find((item) => item.slug === slug)

  // Quan trọng (IN4529): slug sai hoặc không tồn tại → hiển thị trang 404 thay vì crash/trắng trang
  if (!classType) {
    return (
      <NotFoundPage
        title="404 — Không tìm thấy lớp học này"
        description={`Đường dẫn "/lop-hoc/${slug ?? ''}" không khớp với bất kỳ lớp học nào trên GymHub.`}
      />
    )
  }

  return (
    <div className="space-y-6">
      <Link to="/lop-hoc" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <ArrowLeft className="size-4" />
        Quay lại danh sách lớp
      </Link>

      <Card>
        <CardHeader>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge>{classType.level}</Badge>
            <Badge variant="outline" className="font-mono">
              /lop-hoc/{classType.slug}
            </Badge>
          </div>
          <CardTitle className="text-2xl">{classType.name}</CardTitle>
          <CardDescription className="text-base">{classType.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <UserCheck className="size-4" /> Huấn luyện viên
              </div>
              <p className="mt-1 font-semibold">{classType.trainerName}</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Clock className="size-4" /> Thời lượng
              </div>
              <p className="mt-1 font-semibold">{classType.durationMin} phút / buổi</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Users className="size-4" /> Sức chứa tối đa
              </div>
              <p className="mt-1 font-semibold">{classType.capacity} học viên</p>
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5 text-sm">
              <Calendar className="size-4 text-primary" />
              <span>
                Buổi sắp tới: <strong>{classType.nextSchedule}</strong>
              </span>
            </div>
            <Link to="/login" className={buttonVariants({ size: 'sm' })}>
              Đăng nhập để đặt chỗ
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
