import { useState } from 'react'
import { Calendar, CheckCircle2, ClipboardCheck, MapPin, Users } from 'lucide-react'
import { useCompleteTrainerSession, useSessions } from '@/features/classes/hooks/use-classes'
import type { RosterStatus } from '@/features/classes/model/class-type.schema'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Alert } from '@/shared/ui/alert'

const STATUS_BADGE: Record<RosterStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  Booked: { label: 'Đã đặt (Booked)', variant: 'secondary' },
  CheckedIn: { label: 'Đã điểm danh', variant: 'default' },
  NoShow: { label: 'Vắng mặt (NoShow)', variant: 'destructive' },
  Waitlisted: { label: 'Hàng chờ', variant: 'outline' },
  Cancelled: { label: 'Đã huỷ', variant: 'outline' },
}

function formatWindow(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt)
  const e = new Date(endsAt)
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return `${startsAt} – ${endsAt}`
  const date = s.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })
  const t1 = s.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  const t2 = e.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return `${date} · ${t1} – ${t2}`
}

export function TrainerSchedulePage() {
  const { data, isLoading } = useSessions({ trainer: 'me' }, false)
  const completeMutation = useCompleteTrainerSession()
  const [notice, setNotice] = useState<string | null>(null)

  const sessions = data?.items ?? []

  const handleComplete = async (sessionId: string, className: string) => {
    setNotice(null)
    try {
      await completeMutation.mutateAsync(sessionId)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Không thể chốt buổi.")
      return
    }
    setNotice(
      `Đã chốt buổi "${className}". Các học viên còn ở trạng thái Booked đã được ghi nhận NoShow.`,
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Lịch dạy &amp; Điểm danh học viên</h1>
        <p className="text-sm text-muted-foreground">
          Xem danh sách học viên theo từng buổi dạy (<code>GET /api/sessions?trainer=me</code>).
          Khi chốt buổi, hệ thống chỉ đánh dấu vắng (<code>NoShow</code>) các lượt còn{' '}
          <code>Booked</code>.
        </p>
      </div>

      {notice && (
        <Alert>
          <CheckCircle2 className="size-4 text-emerald-600" />
          <div>{notice}</div>
        </Alert>
      )}

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <Card key={i} className="h-44 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Hiện chưa có buổi dạy nào được phân công cho bạn.
        </Card>
      ) : (
        <div className="space-y-4">
          {sessions.map((session) => {
            const roster = session.roster ?? []
            const isCompleted = session.status === 'Completed'
            const bookedRemaining = roster.filter((r) => r.status === 'Booked').length

            return (
              <Card key={session.id}>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-lg">{session.classTypeName}</CardTitle>
                      <Badge variant={isCompleted ? 'outline' : 'default'}>
                        {isCompleted ? 'Đã chốt buổi' : 'Sắp diễn ra'}
                      </Badge>
                    </div>
                    <CardDescription className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="size-3.5" />
                        {formatWindow(session.startsAt, session.endsAt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" />
                        {session.room}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" />
                        {session.bookedCount}/{session.capacity} học viên
                      </span>
                    </CardDescription>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={isCompleted ? 'outline' : 'default'}
                    disabled={isCompleted || completeMutation.isPending}
                    onClick={() => handleComplete(session.id, session.classTypeName)}
                  >
                    <ClipboardCheck className="size-4" />
                    {isCompleted
                      ? 'Đã chốt điểm danh'
                      : `Chốt buổi học (${bookedRemaining} chưa check-in)`}
                  </Button>
                </CardHeader>

                <CardContent>
                  {roster.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Chưa có học viên đăng ký buổi này.</p>
                  ) : (
                    <div className="divide-y rounded-lg border">
                      {roster.map((item) => {
                        const badge = STATUS_BADGE[item.status]
                        return (
                          <div
                            key={item.bookingId}
                            className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
                          >
                            <div>
                              <p className="font-medium">{item.memberName}</p>
                              <p className="font-mono text-xs text-muted-foreground">
                                {item.bookingId}
                              </p>
                            </div>
                            <Badge variant={badge.variant}>{badge.label}</Badge>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
