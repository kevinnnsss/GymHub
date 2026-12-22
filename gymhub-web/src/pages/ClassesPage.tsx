import { Link, useSearchParams } from 'react-router'
import { Clock, Search, Users } from 'lucide-react'
import { SAMPLE_CLASS_TYPES } from '@/features/classes/model/class-type.data'
import { Input } from '@/shared/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { Badge } from '@/shared/ui/badge'
import { buttonVariants } from '@/shared/ui/button'

export function ClassesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''

  const filtered = SAMPLE_CLASS_TYPES.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.trainerName.toLowerCase().includes(query.toLowerCase()),
  )

  const handleSearchChange = (value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value.trim()) {
      next.set('q', value)
    } else {
      next.delete('q')
    }
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Danh sách lớp học</h1>
          <p className="text-sm text-muted-foreground">
            Dùng URL slug thân thiện SEO (ví dụ <code>/lop-hoc/yoga-co-ban</code>). Thử gõ slug
            sai để kiểm tra trang 404.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Tìm lớp hoặc HLV..."
            className="pl-9"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Không tìm thấy lớp nào khớp với từ khoá &ldquo;{query}&rdquo;.
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.slug} className="flex flex-col">
              <CardHeader>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Badge variant="secondary">{item.level}</Badge>
                  <span className="font-mono text-xs text-muted-foreground">/{item.slug}</span>
                </div>
                <CardTitle>{item.name}</CardTitle>
                <CardDescription>{item.description}</CardDescription>
              </CardHeader>
              <CardContent className="mt-auto space-y-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" />
                    {item.durationMin} phút
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" />
                    Tối đa {item.capacity} chỗ
                  </span>
                </div>
                <p className="text-xs font-medium text-foreground">
                  Lịch gần nhất: {item.nextSchedule}
                </p>
                <Link
                  to={`/lop-hoc/${item.slug}`}
                  className={buttonVariants({ variant: 'default', size: 'sm', className: 'w-full' })}
                >
                  Xem chi tiết &amp; Đặt chỗ
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
