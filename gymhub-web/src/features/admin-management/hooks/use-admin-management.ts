import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminManagementApi } from '../api/admin-management.api'
import type {
  CreateAccountPayload,
  CreateTrainerPayload,
  UpdateAccountPayload,
  UpdateTrainerPayload,
} from '../model/admin-management.schema'

export const adminManagementKeys = {
  trainers: ['admin', 'trainers'] as const,
  accounts: ['admin', 'accounts'] as const,
}

export function useAdminTrainers() {
  return useQuery({
    queryKey: adminManagementKeys.trainers,
    queryFn: () => adminManagementApi.getTrainers(),
  })
}

export function useCreateTrainer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateTrainerPayload) => adminManagementApi.createTrainer(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.trainers })
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: ['trainers'] })
    },
  })
}

export function useUpdateTrainer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateTrainerPayload }) =>
      adminManagementApi.updateTrainer(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.trainers })
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: ['trainers'] })
    },
  })
}

export function useAdminAccounts() {
  return useQuery({
    queryKey: adminManagementKeys.accounts,
    queryFn: () => adminManagementApi.getAccounts(),
  })
}

export function useCreateAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateAccountPayload) => adminManagementApi.createAccount(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.trainers })
      void queryClient.invalidateQueries({ queryKey: ['trainers'] })
    },
  })
}

export function useUpdateAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateAccountPayload }) =>
      adminManagementApi.updateAccount(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.trainers })
      void queryClient.invalidateQueries({ queryKey: ['trainers'] })
    },
  })
}

export function useUpdateBookingLock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, lock, days }: { id: string; lock: boolean; days?: number }) =>
      adminManagementApi.updateBookingLock(id, { lock, days }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminManagementKeys.accounts })
    },
  })
}

export function useResetAccountPassword() {
  return useMutation({
    mutationFn: ({ id, newPassword }: { id: string; newPassword: string }) =>
      adminManagementApi.resetPassword(id, newPassword),
  })
}
