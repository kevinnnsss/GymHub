import { z } from 'zod'
import { httpClient } from '@/shared/api/http-client'
import { parseResponse } from '@/shared/api/parse'
import { ApiError } from '@/shared/api/api-error'
import { useAuthStore } from '@/features/auth/store/auth.store'
import {
  membershipPlanSchema,
  membershipSchema,
  type CreatePlanFormValues,
  type Membership,
  type MembershipPlan,
  type MembershipStatus,
  type PurchaseMembershipFormValues,
} from '../model/membership.schema'
import {
  INITIAL_DEMO_MEMBERSHIPS,
  INITIAL_DEMO_PLANS,
} from '../model/demo-memberships.data'

// Bộ nhớ tạm dùng khi Backend chưa bật (Demo mode) để test xuyên suốt Mốc 2 từ Member sang Admin.
let demoPlansStore: MembershipPlan[] = structuredClone(INITIAL_DEMO_PLANS)
let demoMembershipsStore: Membership[] = structuredClone(INITIAL_DEMO_MEMBERSHIPS)

export function resetDemoMembershipsStore() {
  demoPlansStore = structuredClone(INITIAL_DEMO_PLANS)
  demoMembershipsStore = structuredClone(INITIAL_DEMO_MEMBERSHIPS)
}

function isOfflineNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0
}

function toIsoDateOnly(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addDaysIso(startIso: string, durationDays: number): string {
  const [y, m, d] = startIso.split('-').map(Number)
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1)
  dt.setDate(dt.getDate() + durationDays - 1)
  return toIsoDateOnly(dt)
}

function calculateDemoPrice(basePrice: number, promoCode?: string): number {
  const normalized = promoCode?.trim().toUpperCase() ?? ''
  if (!normalized) {
    return Math.round(basePrice)
  }
  if (normalized === 'SINHVIEN') {
    return Math.round(basePrice * 0.8)
  }
  throw new ApiError(
    `Mã ưu đãi '${promoCode?.trim()}' không hợp lệ. Mã hỗ trợ hiện tại: SINHVIEN (giảm 20%).`,
    { status: 400, code: 'VALIDATION' },
  )
}

export const membershipsApi = {
  async getPlans(allowDemo = true): Promise<MembershipPlan[]> {
    try {
      const res = await httpClient.get('/api/membership-plans')
      return parseResponse(z.array(membershipPlanSchema), res.data)
    } catch (error) {
      if (allowDemo && isOfflineNetworkError(error)) {
        return [...demoPlansStore]
      }
      throw error
    }
  },

  async createPlan(payload: CreatePlanFormValues, allowDemo = true): Promise<MembershipPlan> {
    try {
      const res = await httpClient.post('/api/admin/membership-plans', {
        name: payload.name.trim(),
        durationDays: payload.durationDays,
        price: payload.price,
        description: payload.description.trim() || null,
      })
      return parseResponse(membershipPlanSchema, res.data)
    } catch (error) {
      if (!allowDemo || !isOfflineNetworkError(error)) {
        throw error
      }

      const trimmedName = payload.name.trim()
      const duplicate = demoPlansStore.some(
        (p) => p.name.toLowerCase() === trimmedName.toLowerCase(),
      )
      if (duplicate) {
        throw new ApiError(`Loại gói tập '${trimmedName}' đã tồn tại.`, {
          status: 409,
          code: 'CONFLICT',
        })
      }

      const created: MembershipPlan = {
        id: `plan-${Date.now()}`,
        name: trimmedName,
        durationDays: payload.durationDays,
        price: Math.round(payload.price),
        description: payload.description.trim() || null,
      }
      demoPlansStore = [...demoPlansStore, created].sort(
        (a, b) => a.durationDays - b.durationDays || a.price - b.price,
      )
      return created
    }
  },

  async purchaseMembership(payload: PurchaseMembershipFormValues, allowDemo = true): Promise<Membership> {
    try {
      const res = await httpClient.post('/api/memberships', {
        planId: payload.planId,
        promoCode: payload.promoCode.trim() || null,
      })
      return parseResponse(membershipSchema, res.data)
    } catch (error) {
      if (!allowDemo || !isOfflineNetworkError(error)) {
        throw error
      }

      const plan = demoPlansStore.find((p) => p.id === payload.planId)
      if (!plan) {
        throw new ApiError('Không tìm thấy loại gói tập đã chọn.', {
          status: 404,
          code: 'NOT_FOUND',
        })
      }

      const finalPrice = calculateDemoPrice(plan.price, payload.promoCode)
      const currentUser = useAuthStore.getState().user
      const todayIso = toIsoDateOnly(new Date())

      const created: Membership = {
        id: `mem-${Date.now()}`,
        memberId: currentUser?.id ?? 'demo-member-1',
        memberName: currentUser?.fullName ?? 'Nguyễn Minh An',
        memberEmail: currentUser?.email ?? 'an.member@gymhub.vn',
        planId: plan.id,
        planName: plan.name,
        durationDays: plan.durationDays,
        startDate: todayIso,
        endDate: addDaysIso(todayIso, plan.durationDays),
        finalPrice,
        status: 'PendingPayment',
        createdAt: new Date().toISOString(),
      }

      demoMembershipsStore = [created, ...demoMembershipsStore]
      return created
    }
  },

  async getMyMemberships(allowDemo = true): Promise<Membership[]> {
    try {
      const res = await httpClient.get('/api/me/memberships')
      return parseResponse(z.array(membershipSchema), res.data)
    } catch (error) {
      if (allowDemo && isOfflineNetworkError(error)) {
        const currentUserId = useAuthStore.getState().user?.id ?? 'demo-member-1'
        return demoMembershipsStore.filter((m) => m.memberId === currentUserId)
      }
      throw error
    }
  },

  async getAdminMemberships(status?: MembershipStatus | '', allowDemo = true): Promise<Membership[]> {
    try {
      const res = await httpClient.get('/api/admin/memberships', {
        params: status ? { status } : undefined,
      })
      return parseResponse(z.array(membershipSchema), res.data)
    } catch (error) {
      if (allowDemo && isOfflineNetworkError(error)) {
        if (!status) {
          return [...demoMembershipsStore]
        }
        return demoMembershipsStore.filter((m) => m.status === status)
      }
      throw error
    }
  },

  async confirmPayment(membershipId: string, allowDemo = true): Promise<Membership> {
    try {
      const res = await httpClient.post(
        `/api/memberships/${encodeURIComponent(membershipId)}/confirm-payment`,
      )
      return parseResponse(membershipSchema, res.data)
    } catch (error) {
      if (!allowDemo || !isOfflineNetworkError(error)) {
        throw error
      }

      const existing = demoMembershipsStore.find((m) => m.id === membershipId)
      if (!existing) {
        throw new ApiError('Không tìm thấy hợp đồng gói tập cần xác nhận.', {
          status: 404,
          code: 'NOT_FOUND',
        })
      }

      if (existing.status !== 'PendingPayment') {
        throw new ApiError('Chỉ có thể kích hoạt gói đang ở trạng thái chờ thanh toán.', {
          status: 400,
          code: 'VALIDATION',
        })
      }

      const todayIso = toIsoDateOnly(new Date())
      const updated: Membership = {
        ...existing,
        status: 'Active',
        startDate: todayIso,
        endDate: addDaysIso(todayIso, existing.durationDays),
      }
      demoMembershipsStore = demoMembershipsStore.map((m) =>
        m.id === membershipId ? updated : m,
      )
      return updated
    }
  },
}
