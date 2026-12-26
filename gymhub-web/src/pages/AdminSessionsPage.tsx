import { useEffect, useState } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, CalendarPlus, CheckCircle2, Edit3, MapPin, Users, X } from 'lucide-react'
import {
  sessionFormSchema,
  type ClassSession,
  type SessionFormValues,
} from '@/features/classes/model/class-type.schema'
import { DEMO_CLASS_TYPES, DEMO_TRAINERS } from '@/features/classes/model/demo-schedule.data'
import {
  useClassTypes,
  useCreateSession,
  useSessions,
  useTrainers,
  useUpdateSession,
} from '@/features/classes/hooks/use-classes'
import { ApiError } from '@/shared/api/api-error'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Badge } from '@/shared/ui/badge'
import { Alert } from '@/shared/ui/alert'

function toDateTimeLocal(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    return iso.length >= 16 ? iso.slice(0, 16) : iso
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatSessionWindow(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt)
  const e = new Date(endsAt)
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
    return `${startsAt} - ${endsAt}`
  }
  const date = s.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const t1 = s.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  const t2 = e.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return `${date} · ${t1} – ${t2}`
}

const DEFAULT_FORM_VALUES: SessionFormValues = {
  classTypeId: 'ct-1',
  trainerId: 'demo-trainer-1',
  room: 'Studio Yoga 1',
  startsAt: '2026-12-27T18:00',
  endsAt: '2026-12-27T19:00',
  capacity: 15,
}

export function AdminSessionsPage() {
  const [filterType, setFilterType] = useState('')
  const [filterTrainer, setFilterTrainer] = useState('')
  const [editingSession, setEditingSession] = useState<ClassSession | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const { data: classTypes = DEMO_CLASS_TYPES } = useClassTypes()
  const { data: trainers = DEMO_TRAINERS } = useTrainers()
  const { data: sessionsData, isLoading } = useSessions({
    type: filterType || undefined,
    trainer: filterTrainer || undefined,
  })
  const createMutation = useCreateSession()
  const updateMutation = useUpdateSession()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<SessionFormValues>({
    resolver: zodResolver(sessionFormSchema) as Resolver<SessionFormValues>,
    defaultValues: DEFAULT_FORM_VALUES,
  })

  useEffect(() => {
    if (!editingSession && classTypes.length > 0) {
      const current = getValues('classTypeId')
      if (!classTypes.some((c) => c.id === current)) {
        setValue('classTypeId', classTypes[0].id)
      }
    }
  }, [classTypes, editingSession, getValues, setValue])

  useEffect(() => {
    if (!editingSession && trainers.length > 0) {
      const current = getValues('trainerId')
      if (!trainers.some((t) => t.id === current)) {
        setValue('trainerId', trainers[0].id)
      }
    }
  }, [trainers, editingSession, getValues, setValue])

  const startEdit = (session: ClassSession) => {
    setEditingSession(session)
    setFeedback(null)
    reset({
      classTypeId: session.classTypeId,
      trainerId: session.trainerId,
      room: session.room,
      startsAt: toDateTimeLocal(session.startsAt),
      endsAt: toDateTimeLocal(session.endsAt),
      capacity: session.capacity,
    })
  }

  const cancelEdit = () => {
    setEditingSession(null)
    setFeedback(null)
    reset(DEFAULT_FORM_VALUES)
  }

  const onSubmit = async (values: SessionFormValues) => {
    setFeedback(null)
    try {
      if (editingSession) {
        await updateMutation.mutateAsync({ id: editingSession.id, payload: values })
        setFeedback({ type: 'success', text: `Đã cập nhật buổi lớp ${editingSession.id} thành công.` })
        setEditingSession(null)
        reset(DEFAULT_FORM_VALUES)
      } else {
        const created = await createMutation.mutateAsync(values)
        setFeedback({
          type: 'success',
          text: `Đã tạo buổi lớp "${created.classTypeName}" thành công.`,
        })
      }
    } catch (err) {
      if (err instanceof ApiError) {
        for (const [field, message] of Object.entries(err.fieldErrors)) {
          if (message && field in DEFAULT_FORM_VALUES) {
            setError(field as keyof SessionFormValues, { message })
          }
        }
        setFeedback({ type: 'error', text: err.message })
      } else {
        setFeedback({ type: 'error', text: 'Không thể lưu buổi lớp. Vui lòng thử lại.' })
      }
    }
  }

  const sessions = sessionsData?.items ?? []
  const isBusy = isSubmitting || createMutation.isPending || updateMutation.isPending

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Quản lý lịch buổi lớp</h1>
        <p className="text-sm text-muted-foreground">
          Tạo và cập nhật <code>ClassSession</code> (loại lớp, HLV, sức chứa, thời gian). Hệ thống
          tự chặn xếp cùng 1 HLV dạy 2 buổi trùng giờ (<strong>QT3 · 409</strong>).
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-lg">
                {editingSession ? `Cập nhật buổi #${editingSession.id}` : 'Tạo buổi lớp mới'}
              </CardTitle>
              {editingSession && (
                <Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>
                  <X className="size-4" />
                  Huỷ sửa
                </Button>
              )}
            </div>
            <CardDescription>
              {editingSession
                ? 'POST /api/admin/sessions/{id}/update'
                : 'POST /api/admin/sessions'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {feedback && (
                <Alert variant={feedback.type === 'error' ? 'destructive' : 'default'}>
                  {feedback.type === 'error' ? (
                    <AlertCircle className="size-4" />
                  ) : (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  )}
                  <div>{feedback.text}</div>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="classTypeId">Loại lớp</Label>
                <select
                  id="classTypeId"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                  {...register('classTypeId')}
                >
                  {classTypes.map((ct) => (
                    <option key={ct.id} value={ct.id}>
                      {ct.name} ({ct.durationMin} phút)
                    </option>
                  ))}
                </select>
                {errors.classTypeId && (
                  <p className="text-xs text-destructive">{errors.classTypeId.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trainerId">Huấn luyện viên</Label>
                <select
                  id="trainerId"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                  {...register('trainerId')}
                >
                  {trainers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} — {t.specialty}
                    </option>
                  ))}
                </select>
                {errors.trainerId && (
                  <p className="text-xs text-destructive">{errors.trainerId.message}</p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="room">Phòng tập</Label>
                  <Input id="room" placeholder="Studio Yoga 1" {...register('room')} />
                  {errors.room && <p className="text-xs text-destructive">{errors.room.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="capacity">Sức chứa</Label>
                  <Input id="capacity" type="number" min={1} max={100} {...register('capacity')} />
                  {errors.capacity && (
                    <p className="text-xs text-destructive">{errors.capacity.message}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="startsAt">Bắt đầu</Label>
                  <Input id="startsAt" type="datetime-local" {...register('startsAt')} />
                  {errors.startsAt && (
                    <p className="text-xs text-destructive">{errors.startsAt.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="endsAt">Kết thúc</Label>
                  <Input id="endsAt" type="datetime-local" {...register('endsAt')} />
                  {errors.endsAt && (
                    <p className="text-xs text-destructive">{errors.endsAt.message}</p>
                  )}
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={isBusy}>
                <CalendarPlus className="size-4" />
                {isBusy
                  ? 'Đang lưu...'
                  : editingSession
                    ? 'Lưu thay đổi buổi lớp'
                    : 'Tạo buổi lớp'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-lg">Lịch buổi lớp hiện có ({sessions.length})</CardTitle>
                <CardDescription>GET /api/sessions</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Lọc theo loại lớp"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Tất cả loại lớp</option>
                  {classTypes.map((ct) => (
                    <option key={ct.id} value={ct.slug}>
                      {ct.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Lọc theo huấn luyện viên"
                  value={filterTrainer}
                  onChange={(e) => setFilterTrainer(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Tất cả HLV</option>
                  {trainers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-20 animate-pulse rounded-lg bg-muted/50" />
                ))}
              </div>
            ) : sessions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Không có buổi lớp nào khớp với bộ lọc hiện tại.
              </p>
            ) : (
              <div className="space-y-3">
                {sessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{session.classTypeName}</span>
                        <Badge variant="outline">{session.trainerName}</Badge>
                        <Badge
                          variant={
                            session.bookedCount >= session.capacity ? 'destructive' : 'secondary'
                          }
                        >
                          <Users className="mr-1 size-3" />
                          {session.bookedCount}/{session.capacity}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span>{formatSessionWindow(session.startsAt, session.endsAt)}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5" />
                          {session.room}
                        </span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => startEdit(session)}
                    >
                      <Edit3 className="size-3.5" />
                      Sửa
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
