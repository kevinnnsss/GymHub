import { useCallback, useState } from 'react'
import { Camera, Keyboard, ScanLine } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { scan } from '@/features/check-ins/api'
import { QrScanner } from '@/features/check-ins/QrScanner'
import { CheckInResult } from '@/features/check-ins/CheckInResult'
import { classKeys } from '@/features/classes/hooks/use-classes'
import { reportsKeys } from '@/features/reports/hooks/use-reports'
import { waitlistKeys } from '@/features/waitlist/hooks/use-waitlist'
import { Button } from '@/shared/ui/button'
import { ApiError } from '@/shared/api/api-error'

export function AdminCheckInPage() {
  const queryClient = useQueryClient()
  const [camera, setCamera] = useState(false)
  const [manual, setManual] = useState('')
  const [notice, setNotice] = useState('')
  const { mutate, reset, data, error, isPending } = useMutation({
    mutationFn: scan,
    retry: false,
    onSuccess: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: classKeys.allSessions }),
        queryClient.invalidateQueries({ queryKey: waitlistKeys.mine }),
        queryClient.invalidateQueries({ queryKey: reportsKeys.attendance }),
        queryClient.invalidateQueries({ queryKey: reportsKeys.notifications }),
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
      ])
    },
  })
  const submit = useCallback((raw: string) => {
    setCamera(false)
    setManual('')
    reset()
    const token = raw.trim()
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      setNotice('Mã không đúng định dạng. Hãy quét QR vào cổng của GymHub.')
      return
    }
    setNotice('')
    mutate(token)
  }, [mutate, reset])
  const cameraFailed = useCallback(() => {
    setCamera(false)
    setNotice('Không mở được camera. Kiểm tra quyền camera, dùng HTTPS hoặc localhost, hoặc nhập mã bên dưới.')
  }, [])
  const message = error instanceof ApiError && error.status === 410
    ? 'Mã QR đã hết hạn hoặc đã sử dụng. Vui lòng yêu cầu hội viên làm mới mã.'
    : error instanceof ApiError && error.status === 403 ? 'Từ chối vào cổng. Vui lòng kiểm tra hiệu lực gói tập.'
    : error ? 'Chưa xác nhận được kết quả. Kiểm tra kết nối và thử với mã mới.' : notice
  return <div className="mx-auto max-w-5xl">
    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Check-in tại quầy</h1>
    <p className="mt-2 mb-6 text-muted-foreground">Đưa mã QR của hội viên vào giữa khung hình.</p>
    <div className="grid items-start gap-5 xl:grid-cols-[1.2fr_1fr]">
      <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
        <h2 className="mb-5 flex items-center gap-2 text-lg font-semibold"><ScanLine className="text-primary" />Quét mã QR</h2>
        <QrScanner active={camera} onScan={submit} onError={cameraFailed} />
        <Button className="mt-4 h-11 w-full" disabled={isPending} onClick={() => {
          reset()
          setNotice('')
          setManual('')
          setCamera(!camera)
        }}><Camera />{camera ? 'Tắt camera' : data ? 'Quét hội viên tiếp theo' : 'Bật camera'}</Button>
        <form className="mt-5 border-t pt-4" onSubmit={event => { event.preventDefault(); submit(manual) }}>
          <label htmlFor="manual" className="flex items-center gap-2 text-sm font-medium"><Keyboard size={17} />Nhập mã thủ công</label>
          <div className="mt-2 flex gap-2">
            <input id="manual" autoComplete="off" disabled={isPending || camera} value={manual}
              className="min-w-0 flex-1 rounded-lg border px-3 text-sm" placeholder="Dán mã của hội viên"
              onChange={e => setManual(e.target.value)} />
            <Button variant="outline" disabled={isPending || camera || !manual.trim()}>Xác nhận</Button>
          </div>
        </form>
      </section>
      <CheckInResult data={data} pending={isPending} error={message} />
    </div>
  </div>
}
