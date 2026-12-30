import { useState } from 'react'
import { Mail, Send } from 'lucide-react'
import {
  useNotificationLogs,
  useSendTestNotification,
} from '@/features/reports/hooks/use-reports'
import { useQuery } from '@tanstack/react-query'
import { reportsApi } from '@/features/reports/api/reports.api'
import { reportsKeys } from '@/features/reports/hooks/use-reports'
import { ApiError } from '@/shared/api/api-error'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'

function formatDateTime(value: string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function AdminReportsPage() {
  const [week, setWeek] = useState(() => monday(new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Ho_Chi_Minh'}).format(new Date())))
  const [mode, setMode] = useState(0)
  const [sort, setSort] = useState('fill')
  const report = useQuery({ queryKey: [...reportsKeys.attendance, 'weekly', week], queryFn: () => reportsApi.getOccupancy(week), refetchInterval: 15000 })
  const { data: logs = [], isLoading: logsLoading } = useNotificationLogs()
  const sendTestMutation = useSendTestNotification()
  const [feedback, setFeedback] = useState<string | null>(null)

  const handleSendTest = async () => {
    setFeedback(null)
    try {
      const res = await sendTestMutation.mutateAsync({
        memberName: 'Nguyễn Văn An',
        memberEmail: 'an.nguyen@gymhub.vn',
        classTypeName: 'Yoga cơ bản',
        room: 'Studio A',
      })
      setFeedback(`${res.message} (EventId: ${res.eventId.slice(0, 8)}…)`)
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Không thể gửi sự kiện mẫu.'
      setFeedback(message)
    }
  }

  const sessions = report.data ?? []
  const capacity = sessions.reduce((n,s) => n+s.capacity,0)
  const occupied = sessions.reduce((n,s) => n+s.occupied,0)
  const waiting = sessions.reduce((n,s) => n+s.waitlisted,0)
  const items = sessions.map(s => ({ ...s, rate: s.capacity ? s.occupied / s.capacity : 0, free: Math.max(0,s.capacity-s.occupied) }))
  const visible = items.filter(s => mode === 0 || (mode === 1 ? s.rate >= 0.8 : s.free >= s.capacity/2))
    .sort((a,b) => sort === 'time' ? Date.parse(a.startsAt)-Date.parse(b.startsAt) : sort === 'free' ? b.free-a.free : b.rate-a.rate)
  const attendance = new Map<string,{ present:number; absent:number }>()
  for (const s of sessions) {
    const counts = attendance.get(s.className) ?? { present:0, absent:0 }
    counts.present += s.checkedIn
    counts.absent += s.noShow
    attendance.set(s.className, counts)
  }
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">Báo cáo lấp đầy</h1>
        <div className="flex flex-wrap items-center gap-2"><Button variant="outline" aria-label="Tuần trước" onClick={() => setWeek(shift(week,-7))}>‹</Button>
        <label className="text-sm">Tuần từ <input className="rounded-lg border bg-card p-2" type="date" value={week} onChange={e => { if(e.target.value) setWeek(monday(e.target.value)) }} /></label>
        <Button variant="outline" aria-label="Tuần sau" onClick={() => setWeek(shift(week,7))}>›</Button></div></div>
      {report.isLoading && <p>Đang tải báo cáo…</p>}
      {report.error && <p role="alert">{report.error.message} <Button variant="outline" onClick={() => report.refetch()}>Thử lại</Button></p>}
      {report.data && <>
        <div className="grid gap-3 sm:grid-cols-3">{[
          ['Lấp đầy toàn tuần', capacity ? (100*occupied/capacity).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%' : '—', occupied+'/'+capacity+' chỗ đã đặt'],
          ['Chỗ còn trống',items.reduce((n,s)=>n+s.free,0),sessions.length+' buổi lớp'],
          ['Lượt đang chờ',waiting,'Trong tuần đã chọn'],
        ].map(([title,value,detail],i) => <div key={title} className={'rounded-2xl border p-5 '+(i===0?'bg-primary/10':'bg-card')}>
          <span>{title}</span><strong className="block text-3xl">{value}</strong><small>{detail}</small></div>)}</div>
        <section className="space-y-4 rounded-2xl border bg-card p-4"><h2 className="text-xl font-semibold">Mức lấp đầy từng buổi</h2>
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-1">
            {['Tất cả','Đông · từ 80%','Còn nhiều chỗ · từ 50% trống'].map((label,i) => <Button key={label} size="sm" variant={mode===i?'default':'secondary'} aria-pressed={mode===i} onClick={() => { setMode(i); setSort(i===2?'free':'fill') }}>{label}</Button>)}</div>
            <label className="text-sm">Sắp xếp <select className="rounded-md border bg-card p-2" value={sort} onChange={e=>setSort(e.target.value)}>
              <option value="fill">Tỷ lệ cao nhất</option><option value="free">Nhiều chỗ trống nhất</option><option value="time">Thời gian bắt đầu</option></select></label></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-muted"><tr>{['Buổi lớp','Tỷ lệ lấp đầy','Chỗ trống','Hàng chờ'].map(t=><th key={t} className="p-3">{t}</th>)}</tr></thead>
          <tbody>{visible.map(s=><tr key={s.id} className="border-t [&>td]:p-3"><td><strong>{s.className}</strong><small className="block">{new Date(s.startsAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'})} · {s.trainerName}</small></td>
            <td><progress className="mr-2 h-2 w-16 accent-primary" max={100} value={s.rate*100} />{(s.rate*100).toLocaleString('vi-VN',{maximumFractionDigits:1})}%<small className="block">{s.occupied}/{s.capacity} đã đặt</small></td>
            <td><strong>{s.free}</strong> chỗ</td><td>{s.waitlisted}</td></tr>)}</tbody></table></div>
          {!visible.length && <p>{sessions.length?'Không có buổi lớp trong nhóm này.':'Tuần này chưa có buổi lớp.'}</p>}
        </section>
        <details className="rounded-xl border bg-card p-4"><summary className="cursor-pointer font-semibold">Chuyên cần theo loại lớp</summary>
          {[...attendance].map(([name,v])=><p className="mt-2" key={name}>{name} · {v.present} đã điểm danh · {v.absent} vắng mặt</p>)}</details>
      </>}
      <details><summary className="cursor-pointer font-semibold">Nhật ký thông báo</summary>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Mail className="size-5 text-primary" />
              Nhật ký Sự kiện Kafka &amp; Email Worker
            </CardTitle>
            <CardDescription>
              Đối chiếu người được đôn từ hàng chờ với email đã gửi (chống gửi trùng bằng EventId).
            </CardDescription>
          </div>
          <Button
            size="sm"
            onClick={() => void handleSendTest()}
            disabled={sendTestMutation.isPending}
          >
            <Send className="size-4" />
            {sendTestMutation.isPending ? 'Đang đẩy sự kiện...' : 'Bắn sự kiện mẫu Kafka'}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {feedback && (
            <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-foreground">
              {feedback}
            </div>
          )}

          {logsLoading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/40" />
          ) : logs.length === 0 ? (
            <div className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
              Chưa có email nào được Worker xử lý trong phiên này. Bấm &ldquo;Bắn sự kiện mẫu Kafka&rdquo; để kiểm thử luồng bất đồng bộ.
            </div>
          ) : (
            <div className="space-y-2.5">
              {logs.map((log) => (
                <div
                  key={log.eventId}
                  className="flex flex-col gap-1.5 rounded-lg border p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{log.eventType}</Badge>
                      <span className="font-medium">{log.subject}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Người nhận: <span className="font-medium text-foreground">{log.recipientName}</span> ({log.recipientEmail}) · EventId:{' '}
                      <code className="font-mono">{log.eventId.slice(0, 8)}</code>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">{log.transport}</Badge>
                    <span>{formatDateTime(log.processedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card></details>
    </div>
  )
}

function shift(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0,10)
}

function monday(date: string) {
  return shift(date, -((new Date(date + 'T00:00:00Z').getUTCDay()+6)%7))
}
