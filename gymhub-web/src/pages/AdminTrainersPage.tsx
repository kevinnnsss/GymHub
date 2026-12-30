import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  Pencil,
  Phone,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import {
  useAdminAccounts,
  useAdminTrainers,
  useCreateTrainer,
  useUpdateTrainer,
} from '@/features/admin-management/hooks/use-admin-management'
import type { AdminTrainer } from '@/features/admin-management/model/admin-management.schema'
import { ApiError } from '@/shared/api/api-error'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

const SPECIALTY_SUGGESTIONS = [
  'Yoga & Pilates',
  'HIIT & Giảm mỡ',
  'Boxing & Cardio',
  'Thể hình & Sức mạnh',
]

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .trim()
}

function toSlug(value: string) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toLocaleUpperCase('vi')
}

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$'
  let pwd = 'Gh'
  for (let i = 0; i < 8; i++) {
    pwd += chars[Math.floor(Math.random() * chars.length)]
  }
  return pwd
}

export function AdminTrainersPage() {
  const navigate = useNavigate()
  const trainersQuery = useAdminTrainers()
  const accountsQuery = useAdminAccounts()
  const createTrainerMutation = useCreateTrainer()
  const updateTrainerMutation = useUpdateTrainer()

  const dialogRef = useRef<HTMLDialogElement>(null)
  const [search, setSearch] = useState('')
  const [specialtyFilter, setSpecialtyFilter] = useState('')
  const [pageFeedback, setPageFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // Modal state
  const [editingTrainer, setEditingTrainer] = useState<AdminTrainer | null>(null)
  const [mode, setMode] = useState<'new' | 'promote'>('new')
  const [selectedMemberId, setSelectedMemberId] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('GymHub@2026')
  const [specialty, setSpecialty] = useState('')
  const [slug, setSlug] = useState('')
  const [bio, setBio] = useState('')

  const trainers = trainersQuery.data ?? []
  const promotableMembers = useMemo(
    () => (accountsQuery.data ?? []).filter((a) => a.role === 'Member'),
    [accountsQuery.data],
  )

  const specialtyOptions = useMemo(() => {
    const set = new Set(SPECIALTY_SUGGESTIONS)
    for (const t of trainers) {
      if (t.specialty?.trim()) set.add(t.specialty.trim())
    }
    return Array.from(set)
  }, [trainers])

  const visibleTrainers = useMemo(() => {
    const q = normalizeText(search)
    return trainers.filter((t) => {
      const hay = normalizeText(`${t.fullName} ${t.specialty ?? ''} ${t.slug} ${t.email}`)
      const matchSearch = !q || hay.includes(q)
      const matchSpec = !specialtyFilter || (t.specialty ?? '') === specialtyFilter
      return matchSearch && matchSpec
    })
  }, [trainers, search, specialtyFilter])

  const totalWeeklySessions = useMemo(
    () => trainers.reduce((sum, t) => sum + t.weeklySessions, 0),
    [trainers],
  )

  const uniqueSpecialtiesCount = useMemo(
    () => new Set(trainers.map((t) => t.specialty).filter(Boolean)).size,
    [trainers],
  )

  const isBusy = createTrainerMutation.isPending || updateTrainerMutation.isPending

  const openCreateModal = () => {
    setEditingTrainer(null)
    setMode('new')
    setFormError(null)
    setFullName('')
    setEmail('')
    setPhone('')
    setPassword('GymHub@2026')
    setSpecialty('')
    setSlug('')
    setBio('')
    const firstMember = promotableMembers[0]
    setSelectedMemberId(firstMember?.id ?? '')
    dialogRef.current?.showModal()
  }

  const openEditModal = (trainer: AdminTrainer) => {
    setEditingTrainer(trainer)
    setMode('new')
    setFormError(null)
    setFullName(trainer.fullName)
    setEmail(trainer.email)
    setPhone(trainer.phone ?? '')
    setSpecialty(trainer.specialty ?? '')
    setSlug(trainer.slug)
    setBio(trainer.bio ?? '')
    dialogRef.current?.showModal()
  }

  const handleModeSwitch = (nextMode: 'new' | 'promote') => {
    setMode(nextMode)
    setFormError(null)
    if (nextMode === 'promote') {
      const member =
        promotableMembers.find((m) => m.id === selectedMemberId) ?? promotableMembers[0]
      if (member) {
        setSelectedMemberId(member.id)
        setSlug(toSlug(member.fullName))
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setPageFeedback(null)

    try {
      if (editingTrainer) {
        const updated = await updateTrainerMutation.mutateAsync({
          id: editingTrainer.id,
          payload: {
            fullName: fullName.trim(),
            phone: phone.trim() || null,
            specialty: specialty.trim(),
            slug: slug.trim() || null,
            bio: bio.trim() || null,
          },
        })
        setPageFeedback({
          type: 'success',
          text: `Đã cập nhật hồ sơ huấn luyện viên "${updated.fullName}".`,
        })
        dialogRef.current?.close()
        return
      }

      if (mode === 'promote') {
        if (!selectedMemberId) {
          setFormError('Không có tài khoản Hội viên nào khả dụng để nâng cấp.')
          return
        }
        const created = await createTrainerMutation.mutateAsync({
          mode: 'promote',
          memberId: selectedMemberId,
          specialty: specialty.trim(),
          slug: slug.trim() || null,
          bio: bio.trim() || null,
        })
        setPageFeedback({
          type: 'success',
          text: `Đã nâng cấp "${created.fullName}" thành Huấn luyện viên.`,
        })
        dialogRef.current?.close()
        return
      }

      const created = await createTrainerMutation.mutateAsync({
        mode: 'new',
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        password,
        specialty: specialty.trim(),
        slug: slug.trim() || null,
        bio: bio.trim() || null,
      })
      setPageFeedback({
        type: 'success',
        text: `Đã tạo tài khoản & hồ sơ huấn luyện viên "${created.fullName}".`,
      })
      dialogRef.current?.close()
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message)
      } else {
        setFormError('Không thể lưu thông tin huấn luyện viên. Vui lòng thử lại.')
      }
    }
  }

  const modalClass =
    'fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,32rem)] overflow-auto rounded-2xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/40'

  return (
    <section className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Huấn luyện viên</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý hồ sơ chuyên môn và tài khoản giảng dạy được gán cho các buổi lớp.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigate('/admin/accounts')}>
            <ShieldCheck className="size-4" />
            Quản lý tài khoản
          </Button>
          <Button onClick={openCreateModal}>
            <UserPlus className="size-4" />
            Thêm huấn luyện viên
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Tổng huấn luyện viên</p>
          <p className="mt-1 text-2xl font-bold">{trainers.length}</p>
          <p className="mt-0.5 text-xs font-medium text-primary">Đang có vai trò Trainer</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Buổi lớp phụ trách tuần này</p>
          <p className="mt-1 text-2xl font-bold">{totalWeeklySessions}</p>
          <p className="mt-0.5 text-xs font-medium text-primary">Đồng bộ với lịch buổi lớp</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Nhóm chuyên môn</p>
          <p className="mt-1 text-2xl font-bold">{uniqueSpecialtiesCount}</p>
          <p className="mt-0.5 text-xs font-medium text-primary">Đa dạng bộ môn nhóm</p>
        </div>
      </div>

      {pageFeedback && (
        <Alert variant={pageFeedback.type === 'error' ? 'destructive' : 'default'}>
          {pageFeedback.type === 'error' ? (
            <AlertCircle className="size-4" />
          ) : (
            <CheckCircle2 className="size-4 text-primary" />
          )}
          <div role="status">{pageFeedback.text}</div>
        </Alert>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          aria-label="Tìm huấn luyện viên"
          placeholder="Tìm theo tên, chuyên môn hoặc email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-sm"
        />
        <select
          aria-label="Lọc theo chuyên môn"
          value={specialtyFilter}
          onChange={(e) => setSpecialtyFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-primary"
        >
          <option value="">Tất cả chuyên môn</option>
          {specialtyOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>

      {trainersQuery.isLoading && (
        <p className="text-sm text-muted-foreground">Đang tải danh sách huấn luyện viên…</p>
      )}

      {trainersQuery.error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <div className="flex items-center justify-between gap-3">
            <span>{trainersQuery.error.message}</span>
            <Button variant="outline" size="sm" onClick={() => trainersQuery.refetch()}>
              Tải lại
            </Button>
          </div>
        </Alert>
      )}

      {trainersQuery.isSuccess && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Đội ngũ đang hoạt động</h2>
            <span className="text-xs text-muted-foreground">
              Hiển thị {visibleTrainers.length} / {trainers.length} huấn luyện viên
            </span>
          </div>

          {visibleTrainers.length === 0 ? (
            <div className="rounded-2xl border bg-card p-10 text-center text-sm text-muted-foreground">
              {search.trim() || specialtyFilter
                ? 'Không tìm thấy huấn luyện viên phù hợp.'
                : 'Chưa có huấn luyện viên nào. Bấm "Thêm huấn luyện viên" để bắt đầu.'}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleTrainers.map((trainer) => (
                <article
                  key={trainer.id}
                  className="flex flex-col gap-3.5 rounded-2xl border bg-card p-5 transition-shadow hover:shadow-sm"
                >
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-sm font-bold text-primary">
                      {getInitials(trainer.fullName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-base font-semibold">{trainer.fullName}</h3>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        @{trainer.slug}
                      </p>
                    </div>
                  </div>

                  <span className="w-fit rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-primary">
                    {trainer.specialty || 'Chưa cập nhật chuyên môn'}
                  </span>

                  <p className="line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">
                    {trainer.bio || 'Chưa có mô tả giới thiệu.'}
                  </p>

                  <div className="space-y-1.5 rounded-xl bg-muted/60 px-3 py-2.5 text-xs text-foreground/80">
                    <div className="flex items-center gap-2">
                      <Mail className="size-3.5 shrink-0 text-primary" />
                      <span className="truncate">{trainer.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="size-3.5 shrink-0 text-primary" />
                      <span>{trainer.phone || 'Chưa có SĐT'}</span>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                    <span className="text-xs font-semibold">
                      {trainer.weeklySessions}{' '}
                      <span className="font-normal text-muted-foreground">buổi/tuần</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(trainer)}
                      >
                        <Pencil className="size-3.5" />
                        Sửa hồ sơ
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          navigate(`/admin/accounts?search=${encodeURIComponent(trainer.email)}`)
                        }
                      >
                        Tài khoản
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Dialog Thêm / Sửa HLV */}
      <dialog
        ref={dialogRef}
        aria-labelledby="trainer-dialog-title"
        className={modalClass}
        onCancel={(e) => {
          if (isBusy) e.preventDefault()
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="trainer-dialog-title" className="text-xl font-semibold">
            {editingTrainer ? 'Chỉnh sửa hồ sơ huấn luyện viên' : 'Thêm huấn luyện viên'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={() => dialogRef.current?.close()}
          >
            Đóng
          </Button>
        </div>

        {!editingTrainer && (
          <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg bg-muted p-1">
            <button
              type="button"
              onClick={() => handleModeSwitch('new')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'new'
                  ? 'bg-card text-primary shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Tạo tài khoản HLV mới
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('promote')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'promote'
                  ? 'bg-card text-primary shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Nâng cấp từ Hội viên
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <div>{formError}</div>
            </Alert>
          )}

          {!editingTrainer && mode === 'promote' ? (
            <div className="space-y-2">
              <p className="rounded-lg border border-primary/20 bg-accent/50 px-3 py-2 text-xs text-accent-foreground">
                Chọn một tài khoản Hội viên hiện có để chuyển vai trò sang <strong>Trainer</strong>{' '}
                và tạo hồ sơ giảng dạy.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="promote-member">Chọn tài khoản hội viên *</Label>
                <select
                  id="promote-member"
                  value={selectedMemberId}
                  onChange={(e) => {
                    setSelectedMemberId(e.target.value)
                    const m = promotableMembers.find((x) => x.id === e.target.value)
                    if (m) setSlug(toSlug(m.fullName))
                  }}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-primary"
                >
                  {promotableMembers.length === 0 ? (
                    <option value="">Không có tài khoản Hội viên nào khả dụng</option>
                  ) : (
                    promotableMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} ({m.email})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="tr-fullname">Họ và tên *</Label>
                <Input
                  id="tr-fullname"
                  required
                  placeholder="VD: Nguyễn Minh Khôi"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value)
                    if (!editingTrainer) setSlug(toSlug(e.target.value))
                  }}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tr-email">Email đăng nhập *</Label>
                  <Input
                    id="tr-email"
                    type="email"
                    required
                    disabled={!!editingTrainer}
                    placeholder="khoi.pt@gymhub.vn"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tr-phone">Số điện thoại</Label>
                  <Input
                    id="tr-phone"
                    placeholder="0909 123 456"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              {!editingTrainer && (
                <div className="space-y-1.5">
                  <Label htmlFor="tr-password">Mật khẩu khởi tạo *</Label>
                  <div className="flex gap-2">
                    <Input
                      id="tr-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPassword(generateTempPassword())}
                    >
                      Tạo ngẫu nhiên
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tr-specialty">Chuyên môn *</Label>
              <Input
                id="tr-specialty"
                required
                list="trainer-specialty-suggestions"
                placeholder="VD: Yoga & Pilates"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
              />
              <datalist id="trainer-specialty-suggestions">
                {SPECIALTY_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tr-slug">Đường dẫn hồ sơ (slug)</Label>
              <Input
                id="tr-slug"
                placeholder="nguyen-minh-khoi"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tr-bio">Giới thiệu &amp; chứng chỉ</Label>
            <textarea
              id="tr-bio"
              rows={3}
              placeholder="VD: 6 năm kinh nghiệm huấn luyện Yoga phục hồi, chứng chỉ RYT-200..."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => dialogRef.current?.close()}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={isBusy}>
              {isBusy
                ? 'Đang lưu...'
                : editingTrainer
                  ? 'Lưu thay đổi'
                  : 'Thêm huấn luyện viên'}
            </Button>
          </div>
        </form>
      </dialog>
    </section>
  )
}
