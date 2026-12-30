import { useEffect, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { classesApi } from '@/features/classes/api/classes.api'
import { reportsKeys } from '@/features/reports/hooks/use-reports'
import { waitlistKeys } from '@/features/waitlist/hooks/use-waitlist'
import { httpClient } from '@/shared/api/http-client'
import { ApiError } from '@/shared/api/api-error'
import { Button } from '@/shared/ui/button'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'

const labels = { Booked: 'Đã đặt', CheckedIn: 'Đã điểm danh', Waitlisted: 'Đang chờ', Cancelled: 'Đã huỷ', NoShow: 'Vắng mặt' }
type HistoryItem = { bookingId: string; className: string; startsAt: string; sessionId: string; status: keyof typeof labels }
type Action = { kind: 'book' | 'wait' | 'cancel'; id: string }
const format = (time: string) => new Date(time).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

export function MemberSchedulePage() {
  const user = useAuthStore(s => s.user)
  const client = useQueryClient()
  const [params] = useSearchParams()
  const [now] = useState(Date.now)
  const [full, setFull] = useState<string>()
  const [notice, setNotice] = useState('')
  const sessions = useQuery({ queryKey: ['sessions', 'member-live'], refetchInterval: 5000, queryFn: () => classesApi.getSessions({}, false) })
  const [personal, setPersonal] = useState(false)
  const [availableOnly, setAvailableOnly] = useState(false)
  const [chosenDay, setChosenDay] = useState<number>()
  const [pending, setPending] = useState<{ action: Action; title: string; detail: string }>()
  const dialog = useRef<HTMLDialogElement>(null)
  function ask(action: Action, title: string, name: string, startsAt: string) {
    setPending({ action, title, detail: name + ' · ' + format(startsAt) })
    dialog.current?.showModal()
  }
  const historyKey = ['my-bookings', user?.id]
  const history = useQuery({ queryKey: historyKey,
    queryFn: async () => (await httpClient.get<HistoryItem[]>('/api/me/bookings')).data })
  const mutation = useMutation({
    mutationFn: async ({ kind, id }: Action) => kind === 'cancel'
      ? httpClient.post('/api/bookings/' + id + '/cancel')
      : httpClient.post('/api/sessions/' + id + '/bookings', { joinWaitlist: kind === 'wait' }),
    onMutate: () => { setNotice(''); setFull(undefined) },
    onError: (err, action) => {
      if (err instanceof ApiError && err.code === 'SESSION_FULL') setFull(action.id)
      setNotice(err.message)
    },
    onSuccess: async (response) => {
      setNotice(labels[response.data.status as keyof typeof labels])
      await Promise.all([
        client.invalidateQueries({ queryKey: historyKey }),
        client.invalidateQueries({ queryKey: ['sessions'] }),
        client.invalidateQueries({ queryKey: waitlistKeys.mine }),
        client.invalidateQueries({ queryKey: reportsKeys.attendance }),
        client.invalidateQueries({ queryKey: reportsKeys.notifications }),
      ])
    },
  })
  const upcoming = sessions.data?.items.filter(s => s.status === 'Scheduled' && Date.parse(s.startsAt) > now) ?? []
  const sorted = [...upcoming].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const initial = sorted.find(s => s.id === params.get('session')) ?? sorted[0]
  const day = chosenDay ?? localDay(initial?.startsAt ?? new Date(now).toISOString())
  const [monthly, setMonthly] = useState(false)
  const [pickerYear, setPickerYear] = useState<number | null>(null)
  const picker = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const selectedDate = new Date(day)
  const year = selectedDate.getUTCFullYear()
  const month = selectedDate.getUTCMonth()
  const anchor = monthly ? Date.UTC(year, month, 1) : day
  const start = anchor - (new Date(anchor).getUTCDay() + 6) % 7 * DAY
  const cells = monthly ? 7 * Math.ceil((Date.UTC(year, month + 1, 1) - start) / (7 * DAY)) : 7
  const classDays = new Set(upcoming.map(s => localDay(s.startsAt)))
  function chooseMonth(y: number, m: number) {
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
    setChosenDay(Date.UTC(y, m, Math.min(selectedDate.getUTCDate(), last)))
  }
  function move(step: number) {
    if (monthly) chooseMonth(year, month + step)
    else setChosenDay(day + step * 7 * DAY)
  }
  useEffect(() => {
    if (pickerYear === null) return
    function dismiss(event: PointerEvent) {
      if (!picker.current?.contains(event.target as Node)) setPickerYear(null)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [pickerYear])
  const activeBooking = (id: string) => history.data?.find(b => b.sessionId === id && b.status !== 'Cancelled')
  const visible = sorted.filter(s => localDay(s.startsAt) === day &&
    (!availableOnly || (s.capacity > s.bookedCount && full !== s.id && !activeBooking(s.id))))
  const row = 'flex flex-wrap items-center gap-4 border-b py-5 last:border-0'
  const info = 'min-w-32 flex-1 border-l-2 border-primary/35 pl-4'
  return <section className="mx-auto max-w-6xl space-y-5">
    <h1 className="text-3xl font-bold tracking-tight">Lịch lớp &amp; đặt chỗ</h1>
    <div className="flex gap-5 border-b">{['Lịch lớp', 'Lịch đặt của tôi'].map((label, i) =>
      <button key={label} aria-pressed={personal === Boolean(i)} className={'border-b-2 py-2 font-semibold ' +
        (personal === Boolean(i) ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}
        onClick={() => setPersonal(Boolean(i))}>{label}</button>)}</div>
    {notice && <p role="status" className="rounded-lg bg-muted px-4 py-2">{notice}</p>}
    {!personal && <>
      <section className="rounded-2xl border bg-card p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div ref={picker} className="relative" onBlur={e => {
            if (!e.currentTarget.contains(e.relatedTarget)) setPickerYear(null)
          }} onKeyDown={e => {
            if (e.key === 'Escape') { setPickerYear(null); trigger.current?.focus() }
          }}>
            <button ref={trigger} className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm font-semibold text-primary" aria-expanded={pickerYear !== null}
              onClick={() => setPickerYear(pickerYear === null ? year : null)}>
              Chọn tháng · {String(month + 1).padStart(2, '0')}/{year}<ChevronDown size={16} />
            </button>
            {pickerYear !== null && <div className="absolute left-0 z-20 mt-2 w-64 max-w-[80vw] rounded-xl border bg-card p-3 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <Button size="icon" variant="ghost" aria-label="Năm trước" onClick={() => setPickerYear(pickerYear - 1)}><ChevronLeft /></Button>
                <strong aria-live="polite">{pickerYear}</strong>
                <Button size="icon" variant="ghost" aria-label="Năm sau" onClick={() => setPickerYear(pickerYear + 1)}><ChevronRight /></Button>
              </div>
              <div className="grid grid-cols-3 gap-1">{Array.from({length:12}, (_, m) =>
                <Button key={m} size="sm" aria-pressed={pickerYear === year && m === month}
                  variant={pickerYear === year && m === month ? 'default' : 'secondary'}
                  onClick={() => { chooseMonth(pickerYear, m); setPickerYear(null); trigger.current?.focus() }}>
                  Tháng {m + 1}
                </Button>)}</div>
            </div>}
          </div>
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label={monthly ? 'Tháng trước' : 'Tuần trước'} onClick={() => move(-1)}><ChevronLeft /></Button>
            <Button size="icon" variant="ghost" aria-label={monthly ? 'Tháng sau' : 'Tuần sau'} onClick={() => move(1)}><ChevronRight /></Button>
            <div className="flex rounded-lg bg-muted p-1">{['Tuần','Tháng'].map((label,i) =>
              <Button key={label} size="sm" variant={monthly === Boolean(i) ? 'default' : 'ghost'}
                aria-pressed={monthly === Boolean(i)} onClick={() => setMonthly(Boolean(i))}>{label}</Button>)}</div>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center sm:gap-2">
          {['T2','T3','T4','T5','T6','T7','CN'].map(label => <span key={label} className="text-xs text-muted-foreground">{label}</span>)}
          {Array.from({length:cells}, (_, i) => {
            const date = start + i * DAY
            const inMonth = new Date(date).getUTCMonth() === month
            return <button key={date} aria-pressed={date === day} onClick={() => setChosenDay(date)}
              aria-label={shortDate(date) + (classDays.has(date) ? ', có lớp' : '')}
              className={'relative rounded-lg py-2 font-semibold ' + (date === day ? 'bg-primary text-primary-foreground' :
                monthly && !inMonth ? 'text-muted-foreground' : 'bg-muted')}>
              {new Date(date).getUTCDate()}
              {classDays.has(date) && <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current" />}
            </button>
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">●　Ngày có lớp</p>
      </section>
      <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">{new Date(day).toLocaleDateString('vi-VN', { timeZone:'UTC', weekday:'long', day:'numeric', month:'numeric' })}</h2>
        <select aria-label="Lọc lớp" className="rounded-lg border bg-card p-2 text-sm" value={availableOnly ? 'open' : 'all'} onChange={e => setAvailableOnly(e.target.value === 'open')}>
          <option value="all">Tất cả lớp</option><option value="open">Còn chỗ</option></select></div>
    </>}
    {personal && <h2 className="text-xl font-semibold">Lịch sử đặt lớp</h2>}
    <div className="rounded-2xl border bg-card px-4 sm:px-6">
      {history.error && <p className="py-4" role="alert">{history.error.message}</p>}
      {!personal && sessions.error && <p className="py-4" role="alert">{sessions.error.message}</p>}
      {(history.isLoading || (!personal && sessions.isLoading)) && <p className="py-4">Đang tải…</p>}
      {!personal && visible.map(s => {
        const active = activeBooking(s.id)
        const seats = Math.max(0, s.capacity - s.bookedCount)
        const isFull = seats === 0 || full === s.id
        const title = isFull ? 'Vào hàng chờ' : 'Đặt chỗ'
        return <div className={row} key={s.id}><strong className="text-xl">{clockTime(s.startsAt)}</strong>
          <div className={info}><h3 className="font-semibold">{s.classTypeName}</h3><small>{s.trainerName} · {s.room}</small></div>
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto"><span className="text-sm font-semibold text-primary">{active ? labels[active.status] : isFull ? 'Hết chỗ' : 'Còn ' + seats + ' chỗ'}</span>
          {!active && <Button variant={isFull ? 'outline' : 'default'} disabled={!history.isSuccess || mutation.isPending}
            onClick={() => ask({ kind: isFull ? 'wait' : 'book', id: s.id }, title, s.classTypeName, s.startsAt)}>{title}</Button>}</div></div>
      })}
      {!personal && sessions.isSuccess && !visible.length && <p className="py-6 text-center text-muted-foreground">Không có lớp phù hợp trong ngày này.</p>}
      {personal && history.isSuccess && !history.data.length && <p className="py-6">Bạn chưa có lượt đặt.</p>}
      {personal && history.data?.map(b => {
        const title = b.status === 'Waitlisted' ? 'Rời hàng chờ' : 'Hủy chỗ'
        return <div key={b.bookingId} className={row}><strong>{clockTime(b.startsAt)}<small className="block">{shortDate(localDay(b.startsAt))}</small></strong>
          <div className={info}><h3 className="font-semibold">{b.className}</h3><small>{labels[b.status]}</small></div>
          {(b.status === 'Booked' || b.status === 'Waitlisted') && <Button variant="outline" disabled={mutation.isPending}
            onClick={() => ask({kind:'cancel', id:b.bookingId}, title, b.className, b.startsAt)}>{title}</Button>}</div>
      })}
    </div>
    <dialog ref={dialog} aria-labelledby="booking-confirm" className="fixed inset-0 m-auto w-[min(90vw,25rem)] rounded-2xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/40">
      <h2 id="booking-confirm" className="text-xl font-semibold">{pending?.title}?</h2><p className="my-4">{pending?.detail}</p>
      <div className="flex justify-end gap-2"><Button autoFocus variant="outline" onClick={() => dialog.current?.close()}>Quay lại</Button>
        <Button onClick={() => { dialog.current?.close(); if (pending) mutation.mutate(pending.action) }}>Xác nhận</Button></div>
    </dialog>
  </section>
}

const DAY = 86400000
const zone = 'Asia/Ho_Chi_Minh'
const dayKey = new Intl.DateTimeFormat('sv-SE', { timeZone: zone })
function localDay(value: string) {
  return Date.parse(dayKey.format(new Date(value)) + 'T00:00:00Z')
}
function shortDate(day: number) {
  return new Date(day).toLocaleDateString('vi-VN', { timeZone:'UTC', day:'2-digit', month:'2-digit' })
}
function clockTime(value: string) {
  return new Date(value).toLocaleTimeString('vi-VN', { timeZone:zone, hour:'2-digit', minute:'2-digit' })
}
