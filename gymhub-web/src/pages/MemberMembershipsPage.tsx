import { useEffect, useState } from 'react'
import { useForm, useWatch, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Sparkles,
  Tag,
} from 'lucide-react'
import {
  purchaseMembershipFormSchema,
  type MembershipStatus,
  type PurchaseMembershipFormValues,
} from '@/features/memberships/model/membership.schema'
import {
  formatCurrencyVnd,
  formatDateVi,
} from '@/features/memberships/model/demo-memberships.data'
import {
  useMembershipPlans,
  useMyMemberships,
  usePurchaseMembership,
} from '@/features/memberships/hooks/use-memberships'
import { ApiError } from '@/shared/api/api-error'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Badge } from '@/shared/ui/badge'
import { Alert } from '@/shared/ui/alert'
import { cn } from '@/shared/lib/utils'

function renderStatusBadge(status: MembershipStatus) {
  switch (status) {
    case 'Active':
      return (
        <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
          Active · Đang hiệu lực
        </Badge>
      )
    case 'PendingPayment':
      return (
        <Badge variant="secondary" className="border-amber-300 bg-amber-100 text-amber-900">
          PendingPayment · Chờ thu tiền
        </Badge>
      )
    case 'Expired':
    default:
      return <Badge variant="outline">Expired · Hết hạn</Badge>
  }
}

export function MemberMembershipsPage() {
  const { data: plans = [], isLoading: isLoadingPlans } = useMembershipPlans()
  const { data: myMemberships = [], isLoading: isLoadingMy } = useMyMemberships()
  const purchaseMutation = usePurchaseMembership()

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PurchaseMembershipFormValues>({
    resolver: zodResolver(purchaseMembershipFormSchema) as Resolver<PurchaseMembershipFormValues>,
    defaultValues: {
      planId: '',
      promoCode: '',
    },
  })

  const selectedPlanId = useWatch({ control, name: 'planId' })
  const promoCodeValue = useWatch({ control, name: 'promoCode' })

  useEffect(() => {
    if (!selectedPlanId && plans.length > 0) {
      setValue('planId', plans[0].id)
    }
  }, [plans, selectedPlanId, setValue])

  const selectedPlan = plans.find((p) => p.id === selectedPlanId)
  const normalizedPromo = promoCodeValue?.trim().toUpperCase() ?? ''
  const estimatedPrice = selectedPlan
    ? normalizedPromo === 'SINHVIEN'
      ? Math.round(selectedPlan.price * 0.8)
      : selectedPlan.price
    : 0

  const onSubmit = async (values: PurchaseMembershipFormValues) => {
    setFeedback(null)
    try {
      const created = await purchaseMutation.mutateAsync(values)
      setFeedback({
        type: 'success',
        text: `Đã tạo hợp đồng "${created.planName}" (${formatCurrencyVnd(created.finalPrice)}) ở trạng thái PendingPayment. Vui lòng thanh toán tại quầy để Admin kích hoạt gói.`,
      })
      reset({ planId: values.planId, promoCode: '' })
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ type: 'error', text: err.message })
      } else {
        setFeedback({ type: 'error', text: 'Không thể đăng ký gói tập. Vui lòng thử lại.' })
      }
    }
  }

  const isBusy = isSubmitting || purchaseMutation.isPending

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Gói tập &amp; Quyền đặt lớp</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chọn loại gói tập phù hợp (<code>MembershipPlan</code>). Hệ thống áp dụng{' '}
          <code>IPricingStrategy</code> &amp; <code>MembershipFactory</code> tạo hợp đồng ở trạng
          thái <code>PendingPayment</code> chờ Admin xác nhận thu tiền.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form đăng ký mua gói */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-lg">Đăng ký mua gói tập</CardTitle>
            <CardDescription>POST /api/memberships</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {feedback && (
                <Alert variant={feedback.type === 'error' ? 'destructive' : 'default'}>
                  {feedback.type === 'error' ? (
                    <AlertCircle className="size-4" />
                  ) : (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  )}
                  <div>{feedback.text}</div>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="planId">Chọn loại gói tập</Label>
                {isLoadingPlans ? (
                  <div className="space-y-2">
                    {[1, 2].map((n) => (
                      <div key={n} className="h-16 animate-pulse rounded-lg bg-muted/50" />
                    ))}
                  </div>
                ) : (
                  <>
                    <select
                      id="planId"
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                      {...register('planId')}
                    >
                      {plans.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.name} — {plan.durationDays} ngày ({formatCurrencyVnd(plan.price)})
                        </option>
                      ))}
                    </select>

                    <div className="grid gap-2 pt-1">
                      {plans.map((plan) => {
                        const active = plan.id === selectedPlanId
                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => setValue('planId', plan.id, { shouldValidate: true })}
                            className={cn(
                              'rounded-xl border p-3 text-left transition-colors',
                              active
                                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                : 'hover:bg-muted/50',
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold">{plan.name}</span>
                              <Badge variant="outline">{plan.durationDays} ngày</Badge>
                            </div>
                            <p className="mt-1 text-sm font-bold text-primary">
                              {formatCurrencyVnd(plan.price)}
                            </p>
                            {plan.description && (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {plan.description}
                              </p>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </>
                )}
                {errors.planId && (
                  <p className="text-xs text-destructive">{errors.planId.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="promoCode">Mã ưu đãi (tuỳ chọn)</Label>
                <div className="relative">
                  <Input
                    id="promoCode"
                    placeholder="Nhập SINHVIEN để giảm 20%"
                    {...register('promoCode')}
                  />
                </div>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Tag className="size-3.5" />
                  Hỗ trợ mã <code>SINHVIEN</code> áp dụng <code>StudentPricingStrategy</code> (-20%).
                </p>
                {errors.promoCode && (
                  <p className="text-xs text-destructive">{errors.promoCode.message}</p>
                )}
              </div>

              {selectedPlan && (
                <div className="rounded-xl border bg-muted/40 p-3.5 text-sm">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Giá niêm yết ({selectedPlan.durationDays} ngày)</span>
                    <span>{formatCurrencyVnd(selectedPlan.price)}</span>
                  </div>
                  {normalizedPromo === 'SINHVIEN' && (
                    <div className="mt-1 flex items-center justify-between text-xs font-medium text-emerald-700">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="size-3.5" />
                        Ưu đãi sinh viên (-20%)
                      </span>
                      <span>-{formatCurrencyVnd(selectedPlan.price - estimatedPrice)}</span>
                    </div>
                  )}
                  <div className="mt-2 flex items-center justify-between border-t pt-2 font-bold text-foreground">
                    <span>Thành tiền cần thanh toán</span>
                    <span className="text-primary">{formatCurrencyVnd(estimatedPrice)}</span>
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" disabled={isBusy || plans.length === 0}>
                <CreditCard className="size-4" />
                {isBusy ? 'Đang tạo hợp đồng...' : 'Mua gói tập'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Danh sách gói của tôi */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-lg">
              Gói tập của tôi ({myMemberships.length})
            </CardTitle>
            <CardDescription>GET /api/me/memberships</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingMy ? (
              <div className="space-y-3">
                {[1, 2].map((n) => (
                  <div key={n} className="h-24 animate-pulse rounded-lg bg-muted/50" />
                ))}
              </div>
            ) : myMemberships.length === 0 ? (
              <div className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
                Bạn chưa đăng ký gói tập nào. Hãy chọn một gói bên trái để bắt đầu!
              </div>
            ) : (
              <div className="space-y-3">
                {myMemberships.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{m.planName}</span>
                        {renderStatusBadge(m.status)}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Thời hạn:{' '}
                        <strong>
                          {formatDateVi(m.startDate)} → {formatDateVi(m.endDate)}
                        </strong>{' '}
                        ({m.durationDays} ngày)
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Mã gói: {m.id}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <div className="text-base font-bold text-primary">
                        {formatCurrencyVnd(m.finalPrice)}
                      </div>
                      {m.status === 'PendingPayment' && (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                          <Clock className="size-3" />
                          Chờ Admin duyệt
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
