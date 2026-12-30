import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useSessions } from '@/features/classes/hooks/use-classes'
import { reportsKeys } from '@/features/reports/hooks/use-reports'
import { waitlistKeys } from '@/features/waitlist/hooks/use-waitlist'
import { httpClient } from '@/shared/api/http-client'
import { ApiError } from '@/shared/api/api-error'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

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
  const sessions = useSessions()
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
  const selected = params.get('session')
  const ordered = [...upcoming].sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
  return <main className="space-y-5">
    <h1 className="text-2xl font-bold">Lịch lớp &amp; đặt chỗ</h1>
    {notice && <p role="status">{notice}</p>}
    {sessions.isLoading && <p>Đang tải lịch lớp…</p>}
    {sessions.error && <p role="alert">{sessions.error.message}</p>}
    {sessions.isSuccess && !ordered.length && <p>Chưa có buổi tập sắp tới.</p>}
    {ordered.map(s => {
      const active = history.data?.some(b => b.sessionId === s.id && b.status !== 'Cancelled')
      return <Card key={s.id} className="p-4">
        <h2 className="font-semibold">{s.classTypeName}</h2>
        <p>{format(s.startsAt)} · {s.trainerName} · {s.room} · Còn {s.capacity - s.bookedCount} chỗ</p>
        <Button disabled={mutation.isPending || active} onClick={() => mutation.mutate({ kind: full === s.id ? 'wait' : 'book', id: s.id })}>
          {active ? 'Đã đăng ký' : full === s.id ? 'Vào hàng chờ' : 'Đặt chỗ'}
        </Button>
      </Card>
    })}
    <h2 className="text-xl font-semibold">Lịch sử đặt lớp</h2>
    {history.isLoading && <p>Đang tải lịch sử…</p>}
    {history.error && <p role="alert">{history.error.message}</p>}
    {history.isSuccess && !history.data.length && <p>Bạn chưa có lượt đặt.</p>}
    {history.data?.map(b => <Card className="p-4" key={b.bookingId}>
      <h3 className="font-semibold">{b.className} · {labels[b.status]}</h3>
      <p>{format(b.startsAt)}</p><small>Mã lượt đặt {b.bookingId}</small>
      {(b.status === 'Booked' || b.status === 'Waitlisted') && <Button variant="outline" disabled={mutation.isPending}
        onClick={() => mutation.mutate({ kind: 'cancel', id: b.bookingId })}>{b.status === 'Waitlisted' ? 'Rời hàng chờ' : 'Huỷ chỗ'}</Button>}
    </Card>)}
  </main>
}

