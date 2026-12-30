import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  Pencil,
  Unlock,
  UserPlus,
} from 'lucide-react'
import { useAuthStore } from '@/features/auth/store/auth.store'
import type { UserRole } from '@/features/auth/model/auth.schema'
import {
  useAdminAccounts,
  useCreateAccount,
  useResetAccountPassword,
  useUpdateAccount,
  useUpdateBookingLock,
} from '@/features/admin-management/hooks/use-admin-management'
import type { AdminAccount } from '@/features/admin-management/model/admin-management.schema'
import { ApiError } from '@/shared/api/api-error'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

const ROLE_LABELS: Record<UserRole, string> = {
  Member: 'Hội viên',
  Trainer: 'Huấn luyện viên',
  Admin: 'Quản trị viên',
}

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  Member: 'bg-slate-100 text-slate-700',
  Trainer: 'bg-accent text-primary',
  Admin: 'bg-violet-100 text-violet-700',
}

const AVATAR_CLASSES: Record<UserRole, string> = {
  Member: 'bg-slate-200 text-slate-700',
  Trainer: 'bg-accent text-primary',
  Admin: 'bg-violet-100 text-violet-700',
}

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .trim()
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

function formatDateVi(iso?: string | null) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

function isCurrentlyLocked(iso?: string | null) {
  if (!iso) return false
  const ts = Date.parse(iso)
  return !Number.isNaN(ts) && ts > Date.now()
}

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$'
  let pwd = 'Gh'
  for (let i = 0; i < 8; i++) {
    pwd += chars[Math.floor(Math.random() * chars.length)]
  }
  return pwd
}

export function AdminAccountsPage() {
  const [searchParams] = useSearchParams()
  const currentUser = useAuthStore((s) => s.user)

  const accountsQuery = useAdminAccounts()
  const createAccountMutation = useCreateAccount()
  const updateAccountMutation = useUpdateAccount()
  const bookingLockMutation = useUpdateBookingLock()
  const resetPasswordMutation = useResetAccountPassword()

  const accountDialogRef = useRef<HTMLDialogElement>(null)
  const resetPwdDialogRef = useRef<HTMLDialogElement>(null)

  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [roleFilter, setRoleFilter] = useState<'' | UserRole>('')
  const [lockFilter, setLockFilter] = useState<'' | 'active' | 'locked'>('')
  const [pageFeedback, setPageFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // Account modal state
  const [editingAccount, setEditingAccount] = useState<AdminAccount | null>(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<UserRole>('Member')
  const [password, setPassword] = useState('GymHub@2026')
  const [specialty, setSpecialty] = useState('')
  const [bio, setBio] = useState('')

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null)
  const [newResetPassword, setNewResetPassword] = useState('')
  const [resetError, setResetError] = useState<string | null>(null)

  const accounts = accountsQuery.data ?? []

  const stats = useMemo(() => {
    let members = 0
    let trainers = 0
    let admins = 0
    let locked = 0
    for (const acc of accounts) {
      if (acc.role === 'Member') members++
      else if (acc.role === 'Trainer') trainers++
      else if (acc.role === 'Admin') admins++
      if (isCurrentlyLocked(acc.bookingLockedUntil)) locked++
    }
    return { total: accounts.length, members, trainers, admins, locked }
  }, [accounts])

  const visibleAccounts = useMemo(() => {
    const q = normalizeText(search)
    return accounts.filter((acc) => {
      const hay = normalizeText(`${acc.fullName} ${acc.email} ${acc.phone ?? ''}`)
      const matchSearch = !q || hay.includes(q)
      const matchRole = !roleFilter || acc.role === roleFilter
      const locked = isCurrentlyLocked(acc.bookingLockedUntil)
      const matchLock = !lockFilter || (lockFilter === 'locked' ? locked : !locked)
      return matchSearch && matchRole && matchLock
    })
  }, [accounts, search, roleFilter, lockFilter])

  const isSavingAccount = createAccountMutation.isPending || updateAccountMutation.isPending

  const openCreateModal = () => {
    setEditingAccount(null)
    setFormError(null)
    setFullName('')
    setEmail('')
    setPhone('')
    setRole('Member')
    setPassword('GymHub@2026')
    setSpecialty('')
    setBio('')
    accountDialogRef.current?.showModal()
  }

  const openEditModal = (account: AdminAccount) => {
    setEditingAccount(account)
    setFormError(null)
    setFullName(account.fullName)
    setEmail(account.email)
    setPhone(account.phone ?? '')
    setRole(account.role)
    setSpecialty(account.specialty ?? '')
    setBio(account.bio ?? '')
    accountDialogRef.current?.showModal()
  }

  const openResetPwdModal = (account: AdminAccount) => {
    setResetTarget(account)
    setResetError(null)
    setNewResetPassword(generateTempPassword())
    resetPwdDialogRef.current?.showModal()
  }

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setPageFeedback(null)

    try {
      if (editingAccount) {
        const updated = await updateAccountMutation.mutateAsync({
          id: editingAccount.id,
          payload: {
            fullName: fullName.trim(),
            phone: phone.trim() || null,
            role,
            specialty: role === 'Trainer' ? specialty.trim() || null : null,
            bio: role === 'Trainer' ? bio.trim() || null : null,
          },
        })
        setPageFeedback({
          type: 'success',
          text: `Đã cập nhật tài khoản "${updated.fullName}" (${ROLE_LABELS[updated.role]}).`,
        })
        accountDialogRef.current?.close()
        return
      }

      const created = await createAccountMutation.mutateAsync({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        role,
        password,
        specialty: role === 'Trainer' ? specialty.trim() || null : null,
        bio: role === 'Trainer' ? bio.trim() || null : null,
      })
      setPageFeedback({
        type: 'success',
        text: `Đã tạo tài khoản "${created.fullName}" với vai trò ${ROLE_LABELS[created.role]}.`,
      })
      accountDialogRef.current?.close()
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message)
      } else {
        setFormError('Không thể lưu tài khoản. Vui lòng thử lại.')
      }
    }
  }

  const handleToggleLock = async (account: AdminAccount) => {
    setPageFeedback(null)
    const locked = isCurrentlyLocked(account.bookingLockedUntil)
    try {
      await bookingLockMutation.mutateAsync({
        id: account.id,
        lock: !locked,
        days: 7,
      })
      setPageFeedback({
        type: 'success',
        text: locked
          ? `Đã mở khóa đặt lịch cho "${account.fullName}".`
          : `Đã khóa đặt lịch 7 ngày cho "${account.fullName}".`,
      })
    } catch (err) {
      setPageFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Không thể cập nhật trạng thái khóa.',
      })
    }
  }

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTarget) return
    setResetError(null)
    setPageFeedback(null)
    try {
      await resetPasswordMutation.mutateAsync({
        id: resetTarget.id,
        newPassword: newResetPassword,
      })
      setPageFeedback({
        type: 'success',
        text: `Đã đặt lại mật khẩu cho "${resetTarget.fullName}".`,
      })
      resetPwdDialogRef.current?.close()
    } catch (err) {
      setResetError(
        err instanceof ApiError ? err.message : 'Không thể đặt lại mật khẩu.',
      )
    }
  }

  const modalClass =
    'fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,32rem)] overflow-auto rounded-2xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/40'

  return (
    <section className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Quản lý tài khoản</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Phân quyền Hội viên / Huấn luyện viên / Quản trị viên, kiểm soát khóa đặt lịch và cấp lại mật khẩu.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <UserPlus className="size-4" />
          Tạo tài khoản mới
        </Button>
      </div>

      {/* Stats */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Tổng tài khoản</p>
          <p className="mt-1 text-2xl font-bold">{stats.total}</p>
          <p className="mt-0.5 text-xs font-medium text-primary">{stats.admins} Quản trị viên</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Hội viên (Member)</p>
          <p className="mt-1 text-2xl font-bold">{stats.members}</p>
          <p className="mt-0.5 text-xs font-medium text-primary">Đặt lớp &amp; check-in QR</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Huấn luyện viên (Trainer)</p>
          <p className="mt-1 text-2xl font-bold">{stats.trainers}</p>
          <p className="mt-0.5 text-xs font-medium text-primary">Đồng bộ mục Huấn luyện viên</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Đang khóa đặt lịch</p>
          <p
            className={`mt-1 text-2xl font-bold ${stats.locked > 0 ? 'text-destructive' : ''}`}
          >
            {stats.locked}
          </p>
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">Theo chính sách No-Show</p>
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

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          aria-label="Tìm tài khoản"
          placeholder="Tìm theo họ tên, email, số điện thoại..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />

        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {(['', 'Member', 'Trainer', 'Admin'] as const).map((r) => (
            <button
              key={r || 'all'}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                roleFilter === r
                  ? 'bg-card text-primary shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {r === '' ? 'Tất cả' : ROLE_LABELS[r]}
            </button>
          ))}
        </div>

        <select
          aria-label="Lọc trạng thái đặt lịch"
          value={lockFilter}
          onChange={(e) => setLockFilter(e.target.value as '' | 'active' | 'locked')}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-primary"
        >
          <option value="">Mọi trạng thái đặt lịch</option>
          <option value="active">Đang hoạt động</option>
          <option value="locked">Đang bị khóa đặt lịch</option>
        </select>
      </div>

      {accountsQuery.isLoading && (
        <p className="text-sm text-muted-foreground">Đang tải danh sách tài khoản…</p>
      )}

      {accountsQuery.error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <div className="flex items-center justify-between gap-3">
            <span>{accountsQuery.error.message}</span>
            <Button variant="outline" size="sm" onClick={() => accountsQuery.refetch()}>
              Tải lại
            </Button>
          </div>
        </Alert>
      )}

      {accountsQuery.isSuccess && (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Số điện thoại</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Trạng thái đặt lịch</th>
                  <th className="px-4 py-3">Ngày tạo</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                      Không tìm thấy tài khoản nào khớp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  visibleAccounts.map((acc) => {
                    const isSelf = currentUser?.id === acc.id
                    const locked = isCurrentlyLocked(acc.bookingLockedUntil)
                    return (
                      <tr key={acc.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ${AVATAR_CLASSES[acc.role]}`}
                            >
                              {getInitials(acc.fullName)}
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold">
                                {acc.fullName}
                                {isSelf && (
                                  <span className="ml-1.5 text-xs font-semibold text-primary">
                                    (Bạn)
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground">{acc.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-sm">
                          {acc.phone || <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE_CLASSES[acc.role]}`}
                          >
                            {ROLE_LABELS[acc.role]}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          {locked ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                              <span className="size-1.5 rounded-full bg-red-600" />
                              Khóa đến {formatDateVi(acc.bookingLockedUntil)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                              <span className="size-1.5 rounded-full bg-emerald-600" />
                              Hoạt động
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground">
                          {formatDateVi(acc.createdAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={isSelf}
                              title={
                                isSelf ? 'Không thể tự sửa vai trò tài khoản đang đăng nhập' : undefined
                              }
                              onClick={() => openEditModal(acc)}
                            >
                              <Pencil className="size-3.5" />
                              Sửa / Quyền
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={isSelf || bookingLockMutation.isPending}
                              className={
                                locked
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                              }
                              onClick={() => handleToggleLock(acc)}
                            >
                              {locked ? (
                                <>
                                  <Unlock className="size-3.5" />
                                  Mở khóa
                                </>
                              ) : (
                                <>
                                  <Lock className="size-3.5" />
                                  Khóa 7 ngày
                                </>
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openResetPwdModal(acc)}
                            >
                              <KeyRound className="size-3.5" />
                              Đặt lại MK
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dialog Tạo / Sửa tài khoản */}
      <dialog
        ref={accountDialogRef}
        aria-labelledby="account-dialog-title"
        className={modalClass}
        onCancel={(e) => {
          if (isSavingAccount) e.preventDefault()
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="account-dialog-title" className="text-xl font-semibold">
            {editingAccount ? 'Cập nhật tài khoản & Phân quyền' : 'Tạo tài khoản mới'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSavingAccount}
            onClick={() => accountDialogRef.current?.close()}
          >
            Đóng
          </Button>
        </div>

        <form onSubmit={handleAccountSubmit} className="space-y-4">
          {formError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <div>{formError}</div>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="acc-fullname">Họ và tên *</Label>
            <Input
              id="acc-fullname"
              required
              placeholder="VD: Lê Hoàng Nam"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="acc-email">Email *</Label>
              <Input
                id="acc-email"
                type="email"
                required
                disabled={!!editingAccount}
                placeholder="nam.le@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-phone">Số điện thoại</Label>
              <Input
                id="acc-phone"
                placeholder="0912 345 678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="acc-role">Vai trò hệ thống *</Label>
              <select
                id="acc-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                <option value="Member">Hội viên (Member)</option>
                <option value="Trainer">Huấn luyện viên (Trainer)</option>
                <option value="Admin">Quản trị viên (Admin)</option>
              </select>
            </div>

            {!editingAccount && (
              <div className="space-y-1.5">
                <Label htmlFor="acc-password">Mật khẩu tạm *</Label>
                <Input
                  id="acc-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}
          </div>

          {role === 'Trainer' && (
            <div className="space-y-3 rounded-xl border bg-muted/40 p-3.5">
              <p className="text-xs font-semibold text-primary">
                Thông tin hồ sơ Huấn luyện viên (tự động đồng bộ)
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="acc-specialty">Chuyên môn</Label>
                <Input
                  id="acc-specialty"
                  placeholder="VD: HIIT & Giảm mỡ"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-bio">Giới thiệu ngắn</Label>
                <Input
                  id="acc-bio"
                  placeholder="Kinh nghiệm giảng dạy, chứng chỉ..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSavingAccount}
              onClick={() => accountDialogRef.current?.close()}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={isSavingAccount}>
              {isSavingAccount
                ? 'Đang lưu...'
                : editingAccount
                  ? 'Lưu thay đổi'
                  : 'Tạo tài khoản'}
            </Button>
          </div>
        </form>
      </dialog>

      {/* Dialog Đặt lại mật khẩu */}
      <dialog
        ref={resetPwdDialogRef}
        aria-labelledby="reset-pwd-title"
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,26rem)] overflow-auto rounded-2xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/40"
        onCancel={(e) => {
          if (resetPasswordMutation.isPending) e.preventDefault()
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="reset-pwd-title" className="text-xl font-semibold">
            Đặt lại mật khẩu
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={resetPasswordMutation.isPending}
            onClick={() => resetPwdDialogRef.current?.close()}
          >
            Đóng
          </Button>
        </div>

        <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
          {resetError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <div>{resetError}</div>
            </Alert>
          )}
          <p className="text-sm text-muted-foreground">
            Cấp mật khẩu mới cho tài khoản{' '}
            <strong className="text-foreground">
              {resetTarget?.fullName} ({resetTarget?.email})
            </strong>
            .
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="reset-pwd-input">Mật khẩu mới *</Label>
            <div className="flex gap-2">
              <Input
                id="reset-pwd-input"
                required
                minLength={6}
                value={newResetPassword}
                onChange={(e) => setNewResetPassword(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setNewResetPassword(generateTempPassword())}
              >
                Tạo mới
              </Button>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={resetPasswordMutation.isPending}
              onClick={() => resetPwdDialogRef.current?.close()}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={resetPasswordMutation.isPending}>
              {resetPasswordMutation.isPending ? 'Đang cập nhật...' : 'Xác nhận đặt lại'}
            </Button>
          </div>
        </form>
      </dialog>
    </section>
  )
}
