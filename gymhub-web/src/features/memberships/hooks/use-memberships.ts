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

export function useMembershipPlans() {
  return useQuery({
    queryKey: membershipKeys.plans,
    queryFn: () => membershipsApi.getPlans(),
  })
}

export function useMyMemberships() {
  return useQuery({
    queryKey: membershipKeys.myList,
    queryFn: () => membershipsApi.getMyMemberships(),
  })
}

export function useAdminMemberships(status: MembershipStatus | '' = '') {
  return useQuery({
    queryKey: membershipKeys.adminByStatus(status),
    queryFn: () => membershipsApi.getAdminMemberships(status),
  })
}

export function useCreateMembershipPlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreatePlanFormValues) => membershipsApi.createPlan(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: membershipKeys.plans })
    },
  })
}

export function usePurchaseMembership() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: PurchaseMembershipFormValues) =>
      membershipsApi.purchaseMembership(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: membershipKeys.myList })
      void queryClient.invalidateQueries({ queryKey: membershipKeys.adminAll })
    },
  })
}

export function useConfirmMembershipPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (membershipId: string) => membershipsApi.confirmPayment(membershipId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: membershipKeys.adminAll })
      void queryClient.invalidateQueries({ queryKey: membershipKeys.myList })
    },
  })
}
