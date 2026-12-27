import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { BadgeCheck, Copy, RefreshCw, ShieldCheck, Timer } from 'lucide-react'
import { issueQr } from '@/features/check-ins/api'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useMyMemberships } from '@/features/memberships/hooks/use-memberships'
import { Button } from '@/shared/ui/button'

export function MemberQrPage() {
  const user = useAuthStore(s => s.user)
  const plans = useMyMemberships()
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ['entry-qr', user?.id], queryFn: issueQr, gcTime: 0,
    retry: false, refetchOnWindowFocus: false,
  })
  const [now, setNow] = useState(Date.now)
  const [copied, setCopied] = useState('')
  const expiry = data ? Date.parse(data.expiresAt) : 0
  useEffect(() => {
    if (!expiry || isFetching || isError) return
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 500)
    const refresh = setTimeout(() => void refetch(), Math.max(1000, expiry - Date.now()))
    return () => { clearInterval(timer); clearTimeout(refresh) }
  }, [expiry, isError, isFetching, refetch])
  const seconds = Math.max(0, Math.min(60, Math.ceil((expiry - now) / 1000)))
  const valid = data && seconds > 0 && !isFetching && !isError
  const today = new Date(now).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
  const active = plans.data?.some(m => m.status === 'Active' && m.startDate <= today && m.endDate >= today)
  return <div className="mx-auto max-w-md text-center">
    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Mã QR vào cổng</h1>
    <p className="mt-2 mb-5 text-sm text-muted-foreground">Đưa mã này cho lễ tân khi bạn đến phòng tập.</p>
    <section className="overflow-hidden rounded-3xl border bg-card shadow-lg shadow-teal-900/5">
      <header className="relative overflow-hidden bg-gradient-to-br from-teal-950 to-teal-700 p-5 text-white">
        <div className="absolute -top-20 -right-14 size-48 rounded-full border-[24px] border-white/5 ring-12 ring-white/5" />
        <p className="text-xl font-semibold">{user?.fullName}</p>
        <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-teal-100">
          {active && <BadgeCheck size={16} />}{plans.isLoading ? 'Đang kiểm tra gói…' : plans.isError ? 'Chưa xác minh được gói tập' : active ? 'Gói tập còn hiệu lực' : 'Chưa có gói tập còn hiệu lực'}
        </p>
      </header>
      <div className="p-5 sm:px-9">
        <div className="mx-auto grid aspect-square w-full max-w-64 place-items-center rounded-2xl border-2 border-teal-500 bg-white">
          {valid ? <QRCodeSVG value={data.token} size={256} marginSize={4} level="M" fgColor="#072e30"
            className="h-auto w-full rounded-2xl" title="Mã QR cá nhân" />
            : <p role="status" className="p-4 text-sm text-slate-700">{isError ? 'Không tải được mã. Kiểm tra kết nối và thử lại.' : 'Đang tạo mã mới…'}</p>}
        </div>
        <p className="mt-4 flex items-center justify-center gap-2 text-sm font-medium"><Timer size={17} />
          Tự đổi mã sau <strong className="tabular-nums text-primary">{valid ? seconds : '–'} giây</strong></p>
        <div className="mt-3 mb-5 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-teal-500 transition-all" style={{ width: (valid ? seconds / 60 * 100 : 0) + '%' }} />
        </div>
        <div className="flex flex-wrap justify-center gap-2 border-t border-dashed pt-4">
          <Button disabled={isFetching} onClick={() => void refetch()}><RefreshCw />Làm mới mã</Button>
          <Button variant="outline" disabled={!valid} onClick={async () => {
            if (!valid) return
            try { await navigator.clipboard.writeText(data.token); setCopied(data.token) }
            catch { setCopied('failed') }
          }}><Copy />{copied && copied === data?.token ? 'Đã sao chép' : 'Sao chép'}</Button>
        </div>
        {copied === 'failed' && <p role="alert" className="mt-2 text-sm">Trình duyệt chưa cho phép sao chép.</p>}
      </div>
    </section>
    <p className="mt-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
      <ShieldCheck size={16} />Mã chỉ dùng một lần. Không chia sẻ với người khác.</p>
  </div>
}
