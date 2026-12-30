import { useAuthStore } from '@/features/auth/store/auth.store'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { membershipsApi } from '../api/memberships.api'
import type {
  CreatePlanFormValues,
  MembershipStatus,
  PurchaseMembershipFormValues,
} from '../model/membership.schema'

export const membershipKeys = {
  plans: ['membership-plans'] as const,
  myList: ['my-memberships'] as const,
  adminAll: ['admin-memberships'] as const,
  adminByStatus: (status: MembershipStatus | '') => ['admin-memberships', status] as const,
}

export function useMembershipPlans(allowDemo = true) {
  return useQuery({
    queryKey: [...membershipKeys.plans, allowDemo],
    queryFn: () => membershipsApi.getPlans(allowDemo),
    refetchOnMount: allowDemo ? true : 'always',
    refetchInterval: allowDemo ? false : 10000,
  })
}

export function useMyMemberships(allowDemo = true) {
  const userId = useAuthStore(s => s.user?.id)
  return useQuery({
    queryKey: [...membershipKeys.myList, userId, allowDemo],
    queryFn: () => membershipsApi.getMyMemberships(allowDemo),
    refetchInterval: query => !allowDemo && query.state.data?.some(m => m.status === 'PendingPayment') ? 10000 : false,
  })
}

export function useAdminMemberships(status: MembershipStatus | '' = '') {
  return useQuery({
    queryKey: membershipKeys.adminByStatus(status),
    queryFn: () => membershipsApi.getAdminMemberships(status, false),
    refetchInterval: 10000,
  })
}

export function useCreateMembershipPlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreatePlanFormValues) => membershipsApi.createPlan(payload, false),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: membershipKeys.plans })
    },
  })
}

export function usePurchaseMembership() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: PurchaseMembershipFormValues) =>
      membershipsApi.purchaseMembership(payload, false),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: membershipKeys.myList })
      void queryClient.invalidateQueries({ queryKey: membershipKeys.adminAll })
    },
  })
}

export function useConfirmMembershipPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (membershipId: string) => membershipsApi.confirmPayment(membershipId, false),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: membershipKeys.adminAll })
      void queryClient.invalidateQueries({ queryKey: membershipKeys.myList })
    },
  })
}
