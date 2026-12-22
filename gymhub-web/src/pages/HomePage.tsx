import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowRight, CalendarCheck, QrCode, Search, ShieldCheck, Sparkles } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'

const QUICK_FILTERS = [
  { label: 'Yoga Cơ Bản · 18:00', query: 'Yoga' },
  { label: 'Boxing Thể Lực · 19:30', query: 'Boxing' },
  { label: 'Zumba Giảm Cân · T7', query: 'Zumba' },
  { label: 'Xem tất cả lớp', query: '' },
]

export function HomePage() {
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = searchQuery.trim()
    navigate(trimmed ? `/lop-hoc?q=${encodeURIComponent(trimmed)}` : '/lop-hoc')
  }

  return (
    <div>
      {/* Above-the-fold Hero — Full-bleed editorial layout */}
      <section className="relative flex min-h-[min(92vh,820px)] w-full flex-col justify-between overflow-hidden bg-slate-950">
        {/* Background Photo */}
        <img
          src="/gymhub-hero-bright.jpg"
          alt="Không gian phòng tập GymHub hiện đại"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />

        {/* Balanced multi-stop scrim so bright luxury gym stays visible while text pops */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/25 to-transparent"
        />

        {/* Top floating status pills below the transparent header */}
        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pt-22 sm:px-6 sm:pt-24">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/35 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              Cao Lãnh, Đồng Tháp · Mở cửa 05:30 – 22:00
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/35 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
              <QrCode className="size-3.5 text-emerald-300" />
              Check-in QR động 60 giây
            </span>
          </div>
        </div>

        {/* Bottom split: Left editorial typography + Right floating quick-booking card */}
        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col justify-between gap-8 px-4 pt-16 pb-10 sm:px-6 sm:pb-14 lg:flex-row lg:items-end lg:gap-12">
          {/* Left Editorial Headline */}
          <div className="max-w-xl">
            <h1 className="text-white">
              <span className="block text-5xl leading-[1.05] font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
                Tập chuẩn
              </span>
              <span className="mt-1 block font-serif text-5xl leading-[1.08] font-normal italic tracking-normal text-white/95 sm:text-6xl lg:text-7xl">
                chủ động.
              </span>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-white/80 sm:text-base">
              Lớp nhóm Yoga, Boxing, Zumba giới hạn sĩ số tối đa 20 học viên. Hàng chờ tự động,
              kiểm soát gói tập minh bạch và giữ chỗ chỉ trong vài giây.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-medium text-white/75">
              <Link
                to="/lop-hoc"
                className="inline-flex items-center gap-1.5 text-white underline-offset-4 hover:underline"
              >
                Khám phá toàn bộ lịch lớp
                <ArrowRight className="size-3.5" />
              </Link>
              <span className="text-white/30">·</span>
              <Link
                to="/login"
                className="text-white/85 underline-offset-4 hover:text-white hover:underline"
              >
                Dùng thử 3 vai trò (Member / Trainer / Admin)
              </Link>
            </div>
          </div>

          {/* Right Floating Interactive Quick-Booking Widget */}
          <div className="w-full max-w-md rounded-2xl border border-white/60 bg-white/95 p-5 text-slate-900 shadow-2xl backdrop-blur-md sm:p-6">
            <div className="mb-3.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <Sparkles className="size-3.5 text-primary" />
                Tìm lớp &amp; giữ chỗ nhanh
              </span>
              <span className="font-medium text-emerald-700">Còn chỗ hôm nay</span>
            </div>

            <form
              onSubmit={handleQuickSearch}
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 transition-colors focus-within:border-primary/50 focus-within:bg-white"
            >
              <label htmlFor="hero-class-search" className="sr-only">
                Tìm lớp học hoặc huấn luyện viên
              </label>
              <textarea
                id="hero-class-search"
                rows={2}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleQuickSearch(e)
                  }
                }}
                placeholder="VD: Yoga Cơ Bản tối thứ 6, Boxing với HLV Nam, hoặc Zumba cuối tuần..."
                className="w-full resize-none bg-transparent text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-between border-t border-slate-200/80 pt-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Search className="size-3" />
                  Lọc theo bộ môn hoặc tên HLV
                </span>
                <button
                  type="submit"
                  aria-label="Tìm lớp học"
                  className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 hover:bg-primary/90 active:scale-95"
                >
                  <ArrowRight className="size-4" />
                </button>
              </div>
            </form>

            {/* Quick clickable chips */}
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {QUICK_FILTERS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    navigate(
                      item.query ? `/lop-hoc?q=${encodeURIComponent(item.query)}` : '/lop-hoc',
                    )
                  }
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <p className="mt-4 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
              Đủ chỗ tự động vào hàng chờ · Huỷ miễn phí trước giờ tập 2 tiếng
            </p>
          </div>
        </div>
      </section>

      {/* Below the fold: 3 Core Rules */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-widest text-primary uppercase">
              Vận hành minh bạch
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              Ba nguyên tắc cốt lõi của GymHub
            </h2>
          </div>
          <Link
            to="/lop-hoc"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            Xem danh sách lớp học
            <ArrowRight className="size-4" />
          </Link>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CalendarCheck className="mb-2 size-6 text-primary" />
              <CardTitle>Giới hạn tài nguyên</CardTitle>
              <CardDescription>
                Đủ chỗ tự chuyển sang hàng chờ, chặn đặt 2 lớp trùng giờ và kiểm tra hạn gói.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Quy tắc QT1, QT2, QT3
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <ShieldCheck className="mb-2 size-6 text-primary" />
              <CardTitle>Vòng đời trạng thái rõ ràng</CardTitle>
              <CardDescription>
                Booked → CheckedIn / Cancelled (≥ 2h) / NoShow. Vắng 3 lần/30 ngày khoá 7 ngày.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Quy tắc QT4, QT5
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <QrCode className="mb-2 size-6 text-primary" />
              <CardTitle>QR động 60 giây (1 lần)</CardTitle>
              <CardDescription>
                Tự đổi mã mỗi 60 giây qua Redis TTL + GETDEL, chống chụp màn hình chia sẻ thẻ.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Quy tắc QT6 · Cửa sổ ±15 phút
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  )
}
