import { BadgeCheck, CircleAlert, ScanFace } from 'lucide-react'
import type { ScanResult } from './api'

export function CheckInResult({ data, error, pending }: { data?: ScanResult, error: string, pending: boolean }) {
  const title = error ? 'Chưa thể xác nhận' : pending ? 'Đang xác thực…' : !data ? 'Chờ quét mã'
    : data.alreadyCheckedIn ? 'Đã điểm danh trước đó' : data.bookingUpdated ? 'Điểm danh thành công' : 'Vào cổng thành công'
  const Icon = error ? CircleAlert : data ? BadgeCheck : ScanFace
  const color = error ? 'bg-amber-50 text-amber-900' : !data ? 'bg-muted text-muted-foreground'
    : data.bookingUpdated ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-blue-900'
  return <section aria-live="polite" className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
    <h2 className="mb-5 text-lg font-semibold">Kết quả kiểm tra</h2>
    <div className={'rounded-xl p-6 text-center ' + color}>
      <Icon className="mx-auto mb-3 size-12" />
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-2 text-sm">{error || data?.message || (pending ? 'Vui lòng đợi.' : 'Bật camera hoặc nhập mã để kiểm tra hội viên.')}</p>
    </div>
    {data && <dl className="mt-4 divide-y text-sm">
      {[['Hội viên', data.memberName], ['Gói tập', 'Còn hiệu lực'], ['Lớp học', data.className ?? 'Tập tự do'],
        [data.alreadyCheckedIn ? 'Đã điểm danh lúc' : 'Thời gian', new Date(data.checkedInAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })]]
        .map(([label,value]) => <div key={label} className="flex justify-between gap-3 py-4">
          <dt className="text-muted-foreground">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}
    </dl>}
  </section>
}
