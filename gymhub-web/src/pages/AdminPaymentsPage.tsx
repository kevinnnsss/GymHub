import { useState } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  PackagePlus,
  ShieldCheck,
} from 'lucide-react'
import {
  createPlanFormSchema,
  type CreatePlanFormValues,
  type MembershipStatus,
} from '@/features/memberships/model/membership.schema'
import {
  formatCurrencyVnd,
  formatDateVi,
} from '@/features/memberships/model/demo-memberships.data'
import {
  useAdminMemberships,
  useConfirmMembershipPayment,
  useCreateMembershipPlan,
  useMembershipPlans,
} from '@/features/memberships/hooks/use-memberships'
import { ApiError } from '@/shared/api/api-error'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Badge } from '@/shared/ui/badge'
import { Alert } from '@/shared/ui/alert'

function renderStatusBadge(status: MembershipStatus) {
  switch (status) {
    case 'Active':
      return (
        <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
          Active
        </Badge>
      )
    case 'PendingPayment':
      return (
        <Badge variant="secondary" className="border-amber-300 bg-amber-100 text-amber-900">
          PendingPayment
        </Badge>
      )
    case 'Expired':
    default:
      return <Badge variant="outline">Expired</Badge>
  }
}

const DEFAULT_PLAN_VALUES: CreatePlanFormValues = {
  name: '',
  durationDays: 30,
  price: 500000,
  description: '',
}

export function AdminPaymentsPage() {
  const [statusFilter, setStatusFilter] = useState<MembershipStatus | ''>('')
  const [planFeedback, setPlanFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)
  const [paymentFeedback, setPaymentFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  const { data: plans = [] } = useMembershipPlans()
  const { data: memberships = [], isLoading, error: listError } = useAdminMemberships(statusFilter)
  const createPlanMutation = useCreateMembershipPlan()
  const confirmPaymentMutation = useConfirmMembershipPayment()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreatePlanFormValues>({
    resolver: zodResolver(createPlanFormSchema) as Resolver<CreatePlanFormValues>,
    defaultValues: DEFAULT_PLAN_VALUES,
  })

  const onCreatePlan = async (values: CreatePlanFormValues) => {
    setPlanFeedback(null)
    try {
      const created = await createPlanMutation.mutateAsync(values)
      setPlanFeedback({
        type: 'success',
        text: `Đã tạo loại gói "${created.name}" (${created.durationDays} ngày · ${formatCurrencyVnd(created.price)}).`,
      })
      reset(DEFAULT_PLAN_VALUES)
    } catch (err) {
      if (err instanceof ApiError) {
        setPlanFeedback({ type: 'error', text: err.message })
      } else {
        setPlanFeedback({ type: 'error', text: 'Không thể tạo loại gói tập.' })
      }
    }
  }

  const handleConfirmPayment = async (membershipId: string) => {
    setPaymentFeedback(null)
    setConfirmingId(membershipId)
    try {
      const confirmed = await confirmPaymentMutation.mutateAsync(membershipId)
      setPaymentFeedback({
        type: 'success',
        text: `Đã xác nhận thu tiền cho ${confirmed.memberName}. Gói "${confirmed.planName}" chuyển sang Active (${formatDateVi(confirmed.startDate)} → ${formatDateVi(confirmed.endDate)}).`,
      })
    } catch (err) {
      if (err instanceof ApiError) {
        setPaymentFeedback({ type: 'error', text: err.message })
      } else {
        setPaymentFeedback({ type: 'error', text: 'Không thể xác nhận thanh toán.' })
      }
    } finally {
      setConfirmingId(null)
    }
  }

  const isCreatingPlan = isSubmitting || createPlanMutation.isPending

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Quản lý loại gói &amp; Xác nhận thanh toán
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tạo sản phẩm <code>MembershipPlan</code> và xác nhận thu tiền để chuyển hợp đồng hội viên
          từ <code>PendingPayment</code> sang <code>Active</code> (cấp quyền đặt lớp ở Mốc 2).
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Cột trái: Tạo loại gói tập */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-lg">Tạo loại gói tập mới</CardTitle>
            <CardDescription>POST /api/admin/membership-plans</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleSubmit(onCreatePlan)} className="space-y-4" noValidate>
              {planFeedback && (
                <Alert variant={planFeedback.type === 'error' ? 'destructive' : 'default'}>
                  {planFeedback.type === 'error' ? (
                    <AlertCircle className="size-4" />
                  ) : (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  )}
                  <div>{planFeedback.text}</div>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="plan-name">Tên loại gói</Label>
                <Input
                  id="plan-name"
                  placeholder="VD: Gói 6 Tháng Nâng Cao"
                  {...register('name')}
                />
                {errors.name && (
                  <p className="text-xs text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="plan-duration">Thời hạn (ngày)</Label>
                  <Input
                    id="plan-duration"
                    type="number"
                    min={1}
                    max={1095}
                    {...register('durationDays')}
                  />
                  {errors.durationDays && (
                    <p className="text-xs text-destructive">{errors.durationDays.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plan-price">Giá bán (VNĐ)</Label>
                  <Input
                    id="plan-price"
                    type="number"
                    min={0}
                    step={10000}
                    {...register('price')}
                  />
                  {errors.price && (
                    <p className="text-xs text-destructive">{errors.price.message}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-description">Mô tả quyền lợi</Label>
                <Input
                  id="plan-description"
                  placeholder="Tập phòng máy + đăng ký mọi lớp nhóm"
                  {...register('description')}
                />
                {errors.description && (
                  <p className="text-xs text-destructive">{errors.description.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={isCreatingPlan}>
                <PackagePlus className="size-4" />
                {isCreatingPlan ? 'Đang tạo gói...' : 'Tạo loại gói'}
              </Button>
            </form>

            <div className="space-y-2 border-t pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Danh mục gói đang bán ({plans.length})
              </p>
              <div className="space-y-2">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-foreground">{p.name}</span>
                      <span className="ml-2 text-muted-foreground">({p.durationDays} ngày)</span>
                    </div>
                    <span className="font-semibold text-primary">
                      {formatCurrencyVnd(p.price)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Cột phải: Xác nhận thu tiền */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-lg">
                  Hợp đồng gói hội viên {!isLoading && !listError && <span>({memberships.length})</span>}
                </CardTitle>
                <CardDescription>
                  GET /api/admin/memberships · POST /api/memberships/&#123;id&#125;/confirm-payment
                </CardDescription>
              </div>
              <select
                aria-label="Lọc trạng thái thanh toán"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as MembershipStatus | '')}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="PendingPayment">Chờ thu tiền (PendingPayment)</option>
                <option value="Active">Đang hoạt động (Active)</option>
                <option value="Expired">Đã hết hạn (Expired)</option>
              </select>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {paymentFeedback && (
              <Alert variant={paymentFeedback.type === 'error' ? 'destructive' : 'default'}>
                {paymentFeedback.type === 'error' ? (
                  <AlertCircle className="size-4" />
                ) : (
                  <CheckCircle2 className="size-4 text-emerald-600" />
                )}
                <div>{paymentFeedback.text}</div>
              </Alert>
            )}

            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-20 animate-pulse rounded-lg bg-muted/50" />
                ))}
              </div>
            ) : listError ? (
              <Alert variant="destructive">
                {listError instanceof ApiError && listError.status === 403
                  ? 'Phiên hiện tại không có quyền xem hợp đồng. Hãy đăng nhập bằng tài khoản quản trị.'
                  : 'Không tải được danh sách hợp đồng. Vui lòng thử lại.'}
              </Alert>
            ) : memberships.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Không có hợp đồng gói tập nào khớp với bộ lọc hiện tại.
              </p>
            ) : (
              <div className="space-y-3">
                {memberships.map((item) => {
                  const isPending = item.status === 'PendingPayment'
                  const isConfirmingThis =
                    confirmPaymentMutation.isPending && confirmingId === item.id

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{item.memberName}</span>
                          {item.memberEmail && (
                            <span className="text-xs text-muted-foreground">
                              ({item.memberEmail})
                            </span>
                          )}
                          {renderStatusBadge(item.status)}
                        </div>
                        <div className="text-sm">
                          <span className="font-medium text-foreground">{item.planName}</span>
                          <span className="mx-2 text-muted-foreground">·</span>
                          <span className="font-semibold text-primary">
                            {formatCurrencyVnd(item.finalPrice)}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Hiệu lực: {formatDateVi(item.startDate)} → {formatDateVi(item.endDate)}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isPending ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={confirmPaymentMutation.isPending}
                            onClick={() => handleConfirmPayment(item.id)}
                          >
                            <CreditCard className="size-4" />
                            {isConfirmingThis ? 'Đang xác nhận...' : 'Xác nhận đã thu'}
                          </Button>
                        ) : item.status === 'Active' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <ShieldCheck className="size-4" />
                            Đã kích hoạt
                          </span>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
