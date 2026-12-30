import { useRef, useState } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, PackagePlus } from 'lucide-react'
import {
  createPlanFormSchema,
  type CreatePlanFormValues,
} from '@/features/memberships/model/membership.schema'
import {
  formatCurrencyVnd,
} from '@/features/memberships/model/demo-memberships.data'
import {
  useCreateMembershipPlan,
  useMembershipPlans,
} from '@/features/memberships/hooks/use-memberships'
import { ApiError } from '@/shared/api/api-error'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Alert } from '@/shared/ui/alert'
function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd').trim()
}

const DEFAULT_PLAN_VALUES: CreatePlanFormValues = {
  name: '',
  durationDays: 30,
  price: 500000,
  description: '',
}

export function AdminPlansPage() {
  const [search, setSearch] = useState('')
  const plans = useMembershipPlans(false)
  const planDialog = useRef<HTMLDialogElement>(null)
  const [planFeedback, setPlanFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)
  const createPlanMutation = useCreateMembershipPlan()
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
      setSearch('')
      reset(DEFAULT_PLAN_VALUES)
      planDialog.current?.close()
    } catch (err) {
      if (err instanceof ApiError) {
        setPlanFeedback({ type: 'error', text: err.message })
      } else {
        setPlanFeedback({ type: 'error', text: 'Không thể tạo loại gói tập.' })
      }
    }
  }

  const isCreatingPlan = isSubmitting || createPlanMutation.isPending
  const visible = (plans.data ?? []).filter(p => normalize(p.name).includes(normalize(search)))
  const modalClass = 'fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,28rem)] overflow-auto rounded-2xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/40'
  return <section className="mx-auto max-w-7xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold tracking-tight">Danh mục gói tập</h1>
      <Button variant="outline" onClick={() => { setPlanFeedback(null); planDialog.current?.showModal() }}><PackagePlus /> Tạo loại gói</Button>
    </div>
    <Input type="search" aria-label="Tìm gói tập" placeholder="Tìm theo tên gói tập" value={search} onChange={e => setSearch(e.target.value)} className="sm:max-w-sm" />
    {planFeedback?.type === 'success' && <p role="status">{planFeedback.text}</p>}
    {plans.isLoading && <p>Đang tải danh mục…</p>}
    {plans.error && <p role="alert">{plans.error.message} <Button variant="outline" onClick={() => plans.refetch()}>Tải lại</Button></p>}
    {plans.isSuccess && <section><h2 className="mb-3 text-xl font-semibold">Gói đang bán</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{visible.map(plan =>
        <article key={plan.id} className="space-y-2 rounded-2xl border bg-card p-5">
          <small className="font-semibold text-primary">{plan.durationDays} ngày</small>
          <h3 className="text-lg font-semibold">{plan.name}</h3>
          <strong className="block text-2xl">{formatCurrencyVnd(plan.price)}</strong>
          <p className="text-sm text-muted-foreground">{plan.description}</p>
        </article>)}</div>
      {!visible.length && <p>{search.trim() ? 'Không tìm thấy gói phù hợp.' : 'Chưa có gói tập nào.'}</p>}
    </section>}
    <dialog ref={planDialog} aria-labelledby="plan-title" className={modalClass} onCancel={e => { if (isCreatingPlan) e.preventDefault() }}>
      <div className="mb-4 flex items-center justify-between"><h2 id="plan-title" className="text-xl font-semibold">Tạo loại gói tập</h2><Button variant="ghost" disabled={isCreatingPlan} onClick={() => planDialog.current?.close()}>Đóng</Button></div>
      <form onSubmit={handleSubmit(onCreatePlan)} className="space-y-4" noValidate>
        {planFeedback?.type === 'error' && (
          <Alert variant={planFeedback.type === 'error' ? 'destructive' : 'default'}>
            <AlertCircle className="size-4" />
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
    </dialog>
  </section>
}
