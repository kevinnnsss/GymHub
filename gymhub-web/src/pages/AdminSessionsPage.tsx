import { useRef, useState } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, CalendarPlus, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  sessionFormSchema,
  type ClassSession,
  type SessionFormValues,
} from '@/features/classes/model/class-type.schema'
import {
  useClassTypes,
  useCreateSession,
  useSessions,
  useTrainers,
  useUpdateSession,
} from '@/features/classes/hooks/use-classes'
import { ApiError } from '@/shared/api/api-error'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Alert } from '@/shared/ui/alert'

const DAY = 86400000
// Dùng ngày và giờ Việt Nam cho cả lịch và biểu mẫu, kể cả khi máy dùng múi giờ khác.
function gymTime(iso: string) {
  return new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16)
}
function dayKey(day: number) {
  return new Date(day).toISOString().slice(0, 10)
}
function dateLabel(day: number) {
  return new Date(day).toLocaleDateString('vi-VN', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' })
}

const DEFAULT_FORM_VALUES: SessionFormValues = {
  classTypeId: '',
  trainerId: '',
  room: 'Studio Yoga 1',
  startsAt: '',
  endsAt: '',
  capacity: 15,
}

export function AdminSessionsPage() {
  const [filterType, setFilterType] = useState('')
  const [filterTrainer, setFilterTrainer] = useState('')
  const [editingSession, setEditingSession] = useState<ClassSession | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [day, setDay] = useState(() => Date.parse(gymTime(new Date().toISOString()).slice(0,10) + 'T00:00Z'))
  const monday = day - (new Date(day).getUTCDay() + 6) % 7 * DAY
  const dialog = useRef<HTMLDialogElement>(null)
  const typesQuery = useClassTypes(false)
  const trainersQuery = useTrainers(false)
  const classTypes = typesQuery.data ?? []
  const trainers = trainersQuery.data ?? []
  const sessions = useSessions({
    from: dayKey(monday) + 'T00:00:00+07:00',
    to: dayKey(monday + 7 * DAY) + 'T00:00:00+07:00',
    type: filterType || undefined, trainer: filterTrainer || undefined,
  }, false)
  const createMutation = useCreateSession()
  const updateMutation = useUpdateSession()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SessionFormValues>({
    resolver: zodResolver(sessionFormSchema) as Resolver<SessionFormValues>,
    defaultValues: DEFAULT_FORM_VALUES,
  })

  function startCreate() {
    setEditingSession(null)
    setFeedback(null)
    reset({ ...DEFAULT_FORM_VALUES, classTypeId: classTypes.find(c => c.slug === filterType)?.id ?? classTypes[0]?.id,
      trainerId: filterTrainer || trainers[0]?.id, startsAt: dayKey(day) + 'T08:00', endsAt: dayKey(day) + 'T09:00' })
    dialog.current?.showModal()
  }
  const startEdit = (session: ClassSession) => {
    setEditingSession(session)
    setFeedback(null)
    reset({
      classTypeId: session.classTypeId,
      trainerId: session.trainerId,
      room: session.room,
      startsAt: gymTime(session.startsAt),
      endsAt: gymTime(session.endsAt),
      capacity: session.capacity,
    })
    dialog.current?.showModal()
  }

  const onSubmit = async (values: SessionFormValues) => {
    setFeedback(null)
    try {
      const payload = { ...values, startsAt: values.startsAt + ':00+07:00', endsAt: values.endsAt + ':00+07:00' }
      const saved = editingSession
        ? await updateMutation.mutateAsync({ id: editingSession.id, payload })
        : await createMutation.mutateAsync(payload)
      setDay(Date.parse(gymTime(saved.startsAt).slice(0,10) + 'T00:00Z'))
      setFilterType('')
      setFilterTrainer('')
      setFeedback({ type: 'success', text: 'Đã lưu buổi lớp ' + saved.classTypeName + '.' })
      dialog.current?.close()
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

  const isBusy = isSubmitting || createMutation.isPending || updateMutation.isPending
  const items = sessions.data?.items ?? []
  const daily = items.filter(s => gymTime(s.startsAt).startsWith(dayKey(day))).sort((a,b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const loadError = sessions.error || typesQuery.error || trainersQuery.error
  return <section className="mx-auto max-w-6xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold tracking-tight">Quản lý lịch buổi lớp</h1>
      <Button disabled={!classTypes.length || !trainers.length} onClick={startCreate}><CalendarPlus /> Tạo buổi lớp</Button></div>
    <div className="rounded-2xl border bg-card p-4">
      <div className="mb-3 flex items-center justify-between"><strong>{dateLabel(monday)} – {dateLabel(monday + 6*DAY)}</strong><div>
        <Button variant="ghost" size="icon" aria-label="Tuần trước" onClick={() => setDay(day - 7*DAY)}><ChevronLeft /></Button>
        <Button variant="ghost" size="icon" aria-label="Tuần sau" onClick={() => setDay(day + 7*DAY)}><ChevronRight /></Button></div></div>
      <div className="grid grid-cols-7 gap-1">{['T2','T3','T4','T5','T6','T7','CN'].map((label,i) => {
        const n = monday + i * DAY
        return <button key={label} aria-pressed={day === n} className={'rounded-lg py-2 text-xs '+(n === day ? 'bg-primary text-primary-foreground':'bg-muted')} onClick={() => setDay(n)}>
          {label}<strong className="block text-xl">{new Date(n).getUTCDate()}</strong>{sessions.isSuccess ? items.filter(s => gymTime(s.startsAt).startsWith(dayKey(n))).length + ' buổi' : '—'}</button>
      })}</div>
    </div>
    <h2 className="text-xl font-semibold">{dateLabel(day)}</h2>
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
    {feedback?.type === 'success' && <p role="status">{feedback.text}</p>}
    {loadError && <p role="alert">{loadError.message}</p>}
    {sessions.isLoading && <p>Đang tải lịch…</p>}
    {sessions.isSuccess && !daily.length && <p>Không có buổi lớp phù hợp trong ngày này.</p>}
    {daily.map(s => <div key={s.id} className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
      <div><strong>{gymTime(s.startsAt).slice(11)}</strong><small className="block">{gymTime(s.endsAt).slice(11)}</small></div>
      <div className="min-w-36 flex-1 border-l-2 border-primary/30 pl-4"><strong>{s.classTypeName}</strong><small className="block">{s.trainerName} · {s.room}</small></div>
      <div><small>{s.bookedCount}/{s.capacity} đã đặt</small><progress className="block h-2 w-24 accent-primary" value={s.bookedCount} max={s.capacity} /></div>
      <Button variant="outline" disabled={!classTypes.length || !trainers.length} onClick={() => startEdit(s)}>Sửa</Button></div>)}
    <dialog ref={dialog} aria-labelledby="session-title" onCancel={e => { if (isBusy) e.preventDefault() }} className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,30rem)] overflow-auto rounded-2xl border bg-card p-5 text-foreground backdrop:bg-black/40">
      <div className="mb-4 flex items-center justify-between"><h2 id="session-title" className="text-xl font-semibold">{editingSession ? 'Sửa buổi lớp' : 'Tạo buổi lớp'}</h2>
        <Button variant="ghost" disabled={isBusy} onClick={() => dialog.current?.close()}>Quay lại</Button></div>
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
                    : 'Lưu buổi lớp'}
              </Button>
            </form>
    </dialog>
  </section>
}
